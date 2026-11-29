import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { DiaryForm } from "@/components/screens/diary-form";
import { MarkdownBody, type KnownEntries } from "@/components/screens/markdown-body";
import { EmptyState, Entry, Page, PageHeader, Text, Timeline } from "@/components/ui";
import { bogotaNow } from "@/lib/notes/diary";
import { readIndex, readNoteBody } from "@/lib/notes/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("today") };
}

// A diary line is `- HH:MM words`; a line written by hand in another shape keeps no hour.
function splitLine(line: string): { time: string; text: string } {
  const match = /^\s*[-*]\s+(\d{1,2}:\d{2})\s+(.*)$/.exec(line);
  return match ? { time: match[1], text: match[2] } : { time: "", text: line.replace(/^\s*[-*]\s+/, "") };
}

// RC-11: today's note as lines, with the entry field at its foot. Visiting writes nothing.
export default async function TodayPage() {
  const { date } = bogotaNow();
  const [nav, t, format, body, index] = await Promise.all([
    getTranslations("nav"),
    getTranslations("today"),
    getFormatter(),
    readNoteBody(date),
    readIndex({ folder: "", tag: "" }),
  ]);
  const lines = (body ?? "").split("\n").filter((line) => line.trim() !== "").map(splitLine);
  const known: KnownEntries = index.map((entry) => [entry.title.toLowerCase(), { id: entry.id, folder: entry.folder }]);
  // Noon keeps the day the same in every zone the server may run in.
  const day = format.dateTime(new Date(`${date}T12:00:00-05:00`), { weekday: "long", day: "numeric", month: "long", timeZone: "America/Bogota" });

  return (
    <Page>
      <PageHeader title={nav("today")} meta={`${day} · ${t("entries", { count: lines.length })}`} />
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
          <Text>{t("empty")}</Text>
        </EmptyState>
      )}
      <DiaryForm />
    </Page>
  );
}
