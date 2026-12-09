"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { createNote } from "@/app/actions/notes";
import { Button, ButtonLink, Field, FolderField, Form, MonoField, Row, Text } from "@/components/ui";
import { isNewFolder } from "@/lib/notes/facets";
import { failureOf, newNoteSchema } from "@/lib/notes/schema";
import { useProblems } from "./problems";

// RC-31: a title, a folder (the existing ones offered, a new name said to be new) and the text. Nothing is written until «Guardar»
// (RC-80): leaving the form leaves no note.
export function NewNoteForm({ title, folder, folders }: { title: string; folder: string; folders: string[] }) {
  const t = useTranslations("newNote");
  const router = useRouter();
  const problems = useProblems();
  const [values, setValues] = useState({ title, folder, body: "" });
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const parsed = newNoteSchema.safeParse(values);
    if (!parsed.success) {
      setMessage(problems.failure(failureOf(parsed.error)));
      return;
    }
    startTransition(async () => {
      try {
        const result = await createNote(values);
        if (result.ok) router.push(`/notas/${result.value.id}`);
        else setMessage(problems.refusal(result));
      } catch {
        setMessage(problems.refusal({ ok: false, reason: "failed", otherId: null, detail: null }));
      }
    });
  }

  return (
    <Form onSubmit={create}>
      <Field label={t("noteTitle")} value={values.title} onChange={(event) => setValues({ ...values, title: event.target.value })} autoFocus />
      <FolderField
        label={t("folder")}
        folders={folders}
        isNew={isNewFolder(values.folder, folders)}
        newHint={t("newFolder", { folder: values.folder.trim() })}
        placeholder={t("root")}
        value={values.folder}
        onChange={(event) => setValues({ ...values, folder: event.target.value })}
      />
      <MonoField label={t("body")} value={values.body} onChange={(event) => setValues({ ...values, body: event.target.value })} />
      {message ? <Text error>{message}</Text> : null}
      <Row>
        <Button type="submit" disabled={pending || values.title.trim() === ""}>{t(pending ? "saving" : "save")}</Button>
        <ButtonLink href="/notas">{t("cancel")}</ButtonLink>
      </Row>
    </Form>
  );
}
