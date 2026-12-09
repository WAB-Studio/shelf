import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { DiaryForm } from "@/components/screens/diary-form";
import { MarkdownBody, type KnownEntries } from "@/components/screens/markdown-body";
import { ButtonLink, EmptyState, Entry, Page, PageHeader, Text, Timeline } from "@/components/ui";
import { bogotaNow, parseDay, shiftDay } from "@/lib/notes/diary";
import { noteByTitle, readIndex } from "@/lib/notes/queries";

// Noon keeps the day the same in every zone the server may run in.
const noon = (day: string) => new Date(`${day}T12:00:00-05:00`);

// «Hoy» for today, «Ayer» for yesterday, any other day by its date.
async function dayName(date: string, today: string): Promise<{ title: string; isDate: boolean }> {
  const [nav, t, format] = await Promise.all([getTranslations("nav"), getTranslations("today"), getFormatter()]);
  if (date === today) return { title: nav("today"), isDate: false };
  if (date === shiftDay(today, -1)) return { title: t("relYesterday"), isDate: false };
  return { title: format.dateTime(noon(date), { weekday: "long", day: "numeric", month: "long", year: date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric", timeZone: "America/Bogota" }), isDate: true };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const { date: today } = bogotaNow();
  return { title: (await dayName(parseDay((await searchParams).dia, today), today)).title };
}

// A diary line is `- HH:MM words`; a line written by hand in another shape keeps no hour.
function splitLine(line: string): { time: string; text: string } {
  const match = /^\s*[-*]\s+(\d{1,2}:\d{2})\s+(.*)$/.exec(line);
  return match ? { time: match[1], text: match[2] } : { time: "", text: line.replace(/^\s*[-*]\s+/, "") };
}

// RC-11, RC-64, RC-70: a day's note as lines, the entry field at its foot (any day up to today), a link to edit it and to the
// day before and after. Visiting writes nothing.
export default async function TodayPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { date: today } = bogotaNow();
  const date = parseDay((await searchParams).dia, today);
  const [name, t, format, note, index] = await Promise.all([
    dayName(date, today),
    getTranslations("today"),
    getFormatter(),
    noteByTitle(date),
    readIndex({ folder: "", tag: "" }),
  ]);
  const lines = (note?.body ?? "").split("\n").filter((line) => line.trim() !== "").map(splitLine);
  const known: KnownEntries = index.map((entry) => [entry.title.toLowerCase(), { id: entry.id, folder: entry.folder }]);
  const day = format.dateTime(noon(date), { weekday: "long", day: "numeric", month: "long", timeZone: "America/Bogota" });
  const [before, after] = [shiftDay(date, -1), shiftDay(date, 1)];
  const named = (target: string) =>
    target === today
      ? t("relToday")
      : target === shiftDay(today, -1)
        ? t("relYesterday")
        : format.dateTime(noon(target), { day: "numeric", month: "short", timeZone: "America/Bogota" });
  const href = (target: string) => (target === today ? "/hoy" : `/hoy?dia=${target}`);

  return (
    <Page>
      <PageHeader
        title={name.title}
        meta={name.isDate ? undefined : day}
        actions={
          <>
            <ButtonLink quiet href={href(before)}>{t("previous", { day: named(before) })}</ButtonLink>
            {after <= today ? <ButtonLink quiet href={href(after)}>{t("next", { day: named(after) })}</ButtonLink> : null}
            {note ? <ButtonLink href={`/notas/${note.id}?editar=1`}>{t("edit")}</ButtonLink> : null}
          </>
        }
      />
      {lines.length > 0 ? (
        <Timeline>
          {lines.map((line, position) => (
            <Entry key={position} time={line.time}>
              <MarkdownBody inline body={line.text} known={known} />
            </Entry>
          ))}
        </Timeline>
      ) : (
        <EmptyState>
          <Text>{date === today ? t("empty") : t("emptyDay")}</Text>
        </EmptyState>
      )}
      <DiaryForm key={date} day={date === today ? undefined : date} />
    </Page>
  );
}
