"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { tick } from "@/app/actions/notes";

type Props = { checked: boolean; line?: number; note?: { id: string; version: number } };

// RC-83: a task's box. On a note's page it saves the note with the box flipped; anywhere else it only shows the state.
export function TaskBox({ checked, line, note }: Props) {
  const t = useTranslations("note");
  const router = useRouter();
  const [shown, setShown] = useState(checked);
  const [pending, startTransition] = useTransition();

  function flip(done: boolean) {
    if (!note || line === undefined || pending) return;
    setShown(done);
    startTransition(async () => {
      try {
        const result = await tick({ id: note.id, baseVersion: note.version, line, done });
        if (!result.ok) setShown(checked);
      } catch {
        setShown(checked);
      }
      router.refresh();
    });
  }

  return <input type="checkbox" checked={shown} disabled={!note || line === undefined || pending} aria-label={t("task")} onChange={(event) => flip(event.target.checked)} />;
}
