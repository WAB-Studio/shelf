import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { DiaryForm } from "@/components/screens/diary-form";
import { MarkdownBody, type KnownEntries } from "@/components/screens/markdown-body";
import { ButtonLink, EmptyState, Entry, Page, PageHeader, Text, Timeline } from "@/components/ui";
import { bogotaNow, parseDay, shiftDay } from "@/lib/notes/diary";
import { noteByTitle, readIndex } from "@/lib/notes/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("today") };
}

// A diary line is `- HH:MM words`; a line written by hand in another shape keeps no hour.
function splitLine(line: string): { time: string; text: string } {
  const match = /^\s*[-*]\s+(\d{1,2}:\d{2})\s+(.*)$/.exec(line);
  return match ? { time: match[1], text: match[2] } : { time: "", text: line.replace(/^\s*[-*]\s+/, "") };
}

// RC-11, RC-64: a day's note as lines, today's with the entry field at its foot, a link to edit it and to the days beside it.
// Visiting writes nothing.
export default async function TodayPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { date: today } = bogotaNow();
  const date = parseDay((await searchParams).dia, today);
  const [nav, t, format, note, index] = await Promise.all([
    getTranslations("nav"),
    getTranslations("today"),
    getFormatter(),
    noteByTitle(date),
    readIndex({ folder: "", tag: "" }),
  ]);
  const lines = (note?.body ?? "").split("\n").filter((line) => line.trim() !== "").map(splitLine);
  const known: KnownEntries = index.map((entry) => [entry.title.toLowerCase(), { id: entry.id, folder: entry.folder }]);
  // Noon keeps the day the same in every zone the server may run in.
  const noon = (day: string) => new Date(`${day}T12:00:00-05:00`);
  const day = format.dateTime(noon(date), { weekday: "long", day: "numeric", month: "long", timeZone: "America/Bogota" });
  const [before, after] = [shiftDay(date, -1), shiftDay(date, 1)];
  const named = (target: string) =>
    target === today
      ? t("relToday")
      : target === shiftDay(today, -1)
        ? t("relYesterday")
        : target === shiftDay(today, 1)
          ? t("relTomorrow")
          : format.dateTime(noon(target), { day: "numeric", month: "short", timeZone: "America/Bogota" });
  const href = (target: string) => (target === today ? "/hoy" : `/hoy?dia=${target}`);

  return (
    <Page>
      <PageHeader
        title={nav("today")}
        meta={`${day} · ${t("entries", { count: lines.length })}`}
        actions={
          <>
            <ButtonLink href={href(before)}>{t("previous", { day: named(before) })}</ButtonLink>
            {after <= shiftDay(today, 1) ? <ButtonLink href={href(after)}>{t("next", { day: named(after) })}</ButtonLink> : null}
            {note ? <ButtonLink solid href={`/notas/${note.id}?editar=1`}>{t("edit")}</ButtonLink> : null}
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
      {date === today ? <DiaryForm /> : null}
    </Page>
  );
}
