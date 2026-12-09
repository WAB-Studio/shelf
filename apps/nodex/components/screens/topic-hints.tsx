"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { dismissFromHint, replaceFromHint, type HintOutcome } from "@/app/actions/hints";
import { Button, Notice, Row, Text } from "@/components/ui";

type Hint = { id: string; title: string };

// RC-56: «Posible contradicción con [[Y]]» and its two answers; the page re-reads once one is given.
export function TopicHints({ noteId, hints }: { noteId: string; hints: Hint[] }) {
  const t = useTranslations("note");
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function answer(action: (input: unknown) => Promise<HintOutcome>, otherId: string) {
    if (pending) return;
    startTransition(async () => {
      try {
        const result = await action({ id: noteId, otherId });
        setFailed(!result.ok);
        if (result.ok) router.refresh();
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <>
      {hints.map((hint) => (
        <Notice key={hint.id} warn text={t("hintTitle")} links={[{ href: `/notas/${hint.id}`, label: hint.title }]}>
          <Row>
            <Button variant="soft" disabled={pending} onClick={() => answer(replaceFromHint, hint.id)}>{t("hintReplaces")}</Button>
            <Button variant="soft" disabled={pending} onClick={() => answer(dismissFromHint, hint.id)}>{t("hintDismiss")}</Button>
          </Row>
        </Notice>
      ))}
      {failed ? <Text error>{t("hintFailed")}</Text> : null}
    </>
  );
}
