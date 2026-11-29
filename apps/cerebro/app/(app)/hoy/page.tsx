import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { DiaryForm } from "@/components/screens/diary-form";
import { EmptyState, Lines, Stack, Text, Title } from "@/components/ui";
import { bogotaNow } from "@/lib/notes/diary";
import { readNoteBody } from "@/lib/notes/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("today") };
}

// RC-11: today's note as lines, with the entry field at its foot. Visiting writes nothing.
export default async function TodayPage() {
  const { date } = bogotaNow();
  const [nav, t, body] = await Promise.all([getTranslations("nav"), getTranslations("today"), readNoteBody(date)]);
  const lines = (body ?? "").split("\n").filter((line) => line.trim() !== "");

  return (
    <Stack>
      <Title>{nav("today")}</Title>
      <Text>{date}</Text>
      {lines.length > 0 ? (
        <Lines lines={lines} />
      ) : (
        <EmptyState>
          <Text>{t("empty")}</Text>
        </EmptyState>
      )}
      <DiaryForm />
    </Stack>
  );
}
