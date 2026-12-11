"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { createNote } from "@/app/actions/notes";
import { Button, ButtonLink, Field, FolderField, Form, MonoField, Row, Text } from "@/components/ui";
import { clearDraft, readDraft, subscribeNothing, writeDraft } from "@/lib/drafts";
import { isNewFolder } from "@/lib/notes/facets";
import { failureOf, newNoteSchema } from "@/lib/notes/schema";
import { useProblems } from "./problems";

type Values = { title: string; folder: string; body: string };

function valuesOf(stored: string | null): Values | null {
  if (stored === null) return null;
  try {
    const draft = JSON.parse(stored) as Partial<Values>;
    return typeof draft.title === "string" && typeof draft.folder === "string" && typeof draft.body === "string" ? { title: draft.title, folder: draft.folder, body: draft.body } : null;
  } catch {
    return null;
  }
}

// RC-31: a title, a folder (the existing ones offered, a new name said to be new) and the text. Nothing is written until «Guardar»
// (RC-80): leaving the form leaves no note.
export function NewNoteForm({ title, folder, folders }: { title: string; folder: string; folders: string[] }) {
  const t = useTranslations("newNote");
  const router = useRouter();
  const problems = useProblems();
  // What was typed survives a reload of this tab (the desktop app reloads its views), until the note is created.
  const draftKey = `new.${folder}.${title}`;
  const stored = useSyncExternalStore(subscribeNothing, () => readDraft(draftKey), () => null);
  const restored = useMemo(() => valuesOf(stored), [stored]);
  const [typed, setTyped] = useState<Values | null>(null);
  const values = typed ?? restored ?? { title, folder, body: "" };
  function setValues(next: Values) {
    setTyped(next);
    writeDraft(draftKey, JSON.stringify(next));
  }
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
        if (result.ok) {
          clearDraft(draftKey);
          router.push(`/notas/${result.value.id}`);
        } else setMessage(problems.refusal(result));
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
