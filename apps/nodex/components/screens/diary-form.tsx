"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { useTranslations } from "next-intl";

import { appendDiary } from "@/app/actions/diary";
import { Composer, Form, Text } from "@/components/ui";
import { type DiaryEntryFailure, parseDiaryEntry } from "@/lib/notes/diary";
import { clearDraft, readDraft, subscribeNothing, writeDraft } from "@/lib/drafts";

// RC-12, RC-70: Enter adds the line to the day's note: today's, or the past day `day` names.
export function DiaryForm({ day }: { day?: string }) {
  const t = useTranslations("today");
  // A line typed but not added yet survives a reload of this tab (the desktop app reloads its views).
  const draftKey = `diary.${day ?? "today"}`;
  const stored = useSyncExternalStore(subscribeNothing, () => readDraft(draftKey), () => null);
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? stored ?? "";
  function setText(value: string) {
    setTyped(value);
    if (value) writeDraft(draftKey, value);
    else clearDraft(draftKey);
  }
  const [failure, setFailure] = useState<DiaryEntryFailure | "entryRefused" | null>(null);
  const [pending, startTransition] = useTransition();

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // The field stays enabled so it keeps focus; a second Enter waits for the first.
    if (pending) return;
    const entry = parseDiaryEntry(text);
    if (entry.error) {
      setFailure(entry.error);
      return;
    }
    startTransition(async () => {
      try {
        const result = await appendDiary(text, day);
        setFailure(result.ok ? null : result.error);
        if (result.ok) setText("");
      } catch {
        setFailure("entryRefused");
      }
    });
  }

  return (
    <Form docked onSubmit={add}>
      <Composer label={t("add")} value={text} onChange={(event) => setText(event.target.value)} aria-busy={pending} />
      {failure ? <Text error>{t(failure)}</Text> : null}
    </Form>
  );
}
