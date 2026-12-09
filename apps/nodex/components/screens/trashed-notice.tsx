"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { restore } from "@/app/actions/notes";
import { Button, Notice, Row, Text } from "@/components/ui";
import { useProblems } from "./problems";

// RC-59: «Movida a la papelera · Deshacer» after a note goes there; undoing restores it and opens it.
export function TrashedNotice({ id, title }: { id: string; title: string }) {
  const t = useTranslations("note");
  const router = useRouter();
  const problems = useProblems();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function undo() {
    if (pending) return;
    startTransition(async () => {
      try {
        const result = await restore(id);
        if (result.ok) router.push(`/notas/${id}`);
        else setMessage(problems.refusal(result));
      } catch {
        setMessage(t("undoFailed"));
      }
    });
  }

  return (
    <Notice text={t("trashed", { title })} warn={message !== null}>
      <Row>
        <Button variant="soft" disabled={pending} onClick={undo}>{t("undo")}</Button>
      </Row>
      {message ? <Text error>{message}</Text> : null}
    </Notice>
  );
}
