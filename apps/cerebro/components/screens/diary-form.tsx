"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { appendDiary } from "@/app/actions/diary";
import { Field, Form, Text } from "@/components/ui";
import { diaryEntrySchema } from "@/lib/notes/diary";

// RC-12: Enter adds the line to today's note.
export function DiaryForm() {
  const t = useTranslations("today");
  const [text, setText] = useState("");
  const [failure, setFailure] = useState<"entryInvalid" | "entryRefused" | null>(null);
  const [pending, startTransition] = useTransition();

  function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!diaryEntrySchema.safeParse(text).success) {
      setFailure("entryInvalid");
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
      <Field label={t("add")} value={text} onChange={(event) => setText(event.target.value)} disabled={pending} />
      {failure ? <Text error>{t(failure)}</Text> : null}
    </Form>
  );
}
