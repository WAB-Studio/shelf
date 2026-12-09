"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { createNote } from "@/app/actions/notes";
import { Button, Field, FolderField, Form, Text } from "@/components/ui";
import { isNewFolder } from "@/lib/notes/facets";
import { failureOf, newNoteSchema } from "@/lib/notes/schema";
import { useProblems } from "./problems";

// RC-31: a title and a folder (the existing ones offered, a new name said to be new), then the note opens in edit.
export function NewNoteForm({ title, folder, folders }: { title: string; folder: string; folders: string[] }) {
  const t = useTranslations("newNote");
  const router = useRouter();
  const problems = useProblems();
  const [values, setValues] = useState({ title, folder });
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const input = { ...values, body: "" };
    const parsed = newNoteSchema.safeParse(input);
    if (!parsed.success) {
      setMessage(problems.failure(failureOf(parsed.error)));
      return;
    }
    startTransition(async () => {
      try {
        const result = await createNote(input);
        if (result.ok) router.push(`/notas/${result.value.id}?editar=1`);
        else setMessage(problems.refusal(result));
      } catch {
        setMessage(problems.refusal({ ok: false, reason: "failed", otherId: null, detail: null }));
      }
    });
  }

  return (
    <Form onSubmit={create}>
      <Field label={t("noteTitle")} value={values.title} onChange={(event) => setValues({ ...values, title: event.target.value })} autoFocus />
      <FolderField label={t("folder")} folders={folders} isNew={isNewFolder(values.folder, folders)} newHint={t("newFolder")} value={values.folder} onChange={(event) => setValues({ ...values, folder: event.target.value })} />
      {message ? <Text error>{message}</Text> : null}
      <Button type="submit" disabled={pending}>{t(pending ? "creating" : "create")}</Button>
    </Form>
  );
}
