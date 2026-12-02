"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { appendDiary } from "@/app/actions/diary";
import { Composer, Form, Text } from "@/components/ui";
import { type DiaryEntryFailure, parseDiaryEntry } from "@/lib/notes/diary";

// RC-12: Enter adds the line to today's note.
export function DiaryForm() {
  const t = useTranslations("today");
  const [text, setText] = useState("");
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
        const result = await appendDiary(text);
        setFailure(result.ok ? null : result.error);
        if (result.ok) setText("");
      } catch {
        setFailure("entryRefused");
      }
    });
  }

  return (
    <Form onSubmit={add}>
      <Composer label={t("add")} hint={t("hint")} value={text} onChange={(event) => setText(event.target.value)} aria-busy={pending} />
      {failure ? <Text error>{t(failure)}</Text> : null}
    </Form>
  );
}
