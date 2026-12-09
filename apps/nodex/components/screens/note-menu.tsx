"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { rename, saveExisting, trash } from "@/app/actions/notes";
import { Button, Field, FolderField, Form, Menu, Modal, Row, Text } from "@/components/ui";
import { isNewFolder } from "@/lib/notes/facets";
import { useProblems } from "./problems";

type Props = { note: { id: string; title: string; folder: string; body: string; version: number }; folders: string[] };

// `⋯` of a note: Historial, Renombrar (RC-06), Mover and Mover a la papelera (RC-08).
export function NoteMenu({ note, folders }: Props) {
  const t = useTranslations("note");
  const router = useRouter();
  const problems = useProblems();
  const [dialog, setDialog] = useState<"rename" | "move" | null>(null);
  const [value, setValue] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [renamed, setRenamed] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  function open(which: "rename" | "move") {
    setValue(which === "rename" ? note.title : note.folder);
    setMessage(null);
    setRenamed(null);
    setDialog(which);
  }

  function close() {
    setDialog(null);
    router.refresh();
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    startTransition(async () => {
      try {
        // A move saves the same text under another folder, so it names the version too (RC-09).
        const result =
          dialog === "rename"
            ? await rename({ id: note.id, baseVersion: note.version, title: value })
            : await saveExisting({ id: note.id, baseVersion: note.version, title: note.title, folder: value, body: note.body });
        if (!result.ok) {
          setMessage(problems.refusal(result));
        } else if (dialog === "rename") {
          setMessage(null);
          setRenamed((result.value as { changed: number }).changed);
        } else {
          close();
        }
      } catch {
        setMessage(problems.refusal({ ok: false, reason: "failed", otherId: null, detail: null }));
      }
    });
  }

  function moveToTrash() {
    if (pending) return;
    startTransition(async () => {
      try {
        const result = await trash(note.id);
        if (result.ok) router.push(`/notas?movida=${note.id}`);
        else setMessage(problems.refusal(result));
      } catch {
        setMessage(problems.refusal({ ok: false, reason: "failed", otherId: null, detail: null }));
      }
    });
  }

  const items = [
    { label: t("history"), href: `/notas/${note.id}/historial?v=${note.version}` },
    { label: t("rename"), onSelect: () => open("rename") },
    { label: t("move"), onSelect: () => open("move") },
    { label: t("trash"), onSelect: moveToTrash, danger: true },
  ];
  const isRename = dialog === "rename";

  return (
    <>
      <Menu label={t("menu")} items={items} />
      {message && dialog === null ? <Text error>{message}</Text> : null}
      <Modal open={dialog !== null} onClose={close} title={isRename ? t("renameTitle") : t("moveTitle")} description={isRename ? t("renameText") : t("moveText")}>
        {renamed !== null ? (
          <Form onSubmit={(event) => { event.preventDefault(); close(); }}>
            <Text>{t("renamed", { count: renamed })}</Text>
            <Row>
              <Button type="submit">{t("done")}</Button>
            </Row>
          </Form>
        ) : (
          <Form onSubmit={submit}>
            {isRename ? (
              <Field label={t("newTitle")} value={value} onChange={(event) => setValue(event.target.value)} />
            ) : (
              <FolderField label={t("folder")} folders={folders} isNew={isNewFolder(value, folders)} newHint={t("newFolder", { folder: value.trim() })} value={value} onChange={(event) => setValue(event.target.value)} />
            )}
            {message ? <Text error>{message}</Text> : null}
            <Row>
              <Button type="submit" disabled={pending}>{isRename ? t("rename") : t("move")}</Button>
              <Button type="button" variant="soft" onClick={close}>{t("cancel")}</Button>
            </Row>
          </Form>
        )}
      </Modal>
    </>
  );
}
