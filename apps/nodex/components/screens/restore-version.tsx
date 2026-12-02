"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { restoreFromHistory } from "@/app/actions/notes";
import { Button, Text } from "@/components/ui";
import { useProblems } from "./problems";

// RC-07: «Restaurar esta» saves the chosen version as a new one, then opens the note.
export function RestoreVersion({ id, version }: { id: string; version: number }) {
  const t = useTranslations("history");
  const router = useRouter();
  const problems = useProblems();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function restore() {
    if (pending) return;
    startTransition(async () => {
      try {
        const result = await restoreFromHistory({ id, version });
        if (result.ok) router.push(`/notas/${id}`);
        else setMessage(problems.refusal(result));
      } catch {
        setMessage(problems.refusal({ ok: false, reason: "failed", otherId: null, detail: null }));
      }
    });
  }

  return (
    <>
      <Button disabled={pending} onClick={restore}>{t(pending ? "restoring" : "restore")}</Button>
      {message ? <Text error>{message}</Text> : null}
    </>
  );
}
