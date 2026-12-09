"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { dismissFromHint, replaceFromHint, type HintOutcome } from "@/app/actions/hints";
import { Button, Notice, Row, Text } from "@/components/ui";

type Hint = { id: string; title: string };

// RC-56: «Posible contradicción con [[Y]]» and its two answers; the page re-reads once one is given. `about` names the note
// when the screen is not that note's own (RC-60), and then the answer says which note replaces which.
export function TopicHints({ noteId, hints, about }: { noteId: string; hints: Hint[]; about?: string }) {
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
        <Notice
          key={hint.id}
          warn
          text={about ? t("hintBetween") : t("hintTitle")}
          links={about ? [{ href: `/notas/${noteId}`, label: about }, { href: `/notas/${hint.id}`, label: hint.title, before: t("hintAnd") }] : [{ href: `/notas/${hint.id}`, label: hint.title }]}
        >
          <Row>
            <Button variant="soft" disabled={pending} onClick={() => answer(replaceFromHint, hint.id)}>{about ? t("hintReplacesNamed", { title: about }) : t("hintReplaces")}</Button>
            <Button variant="soft" disabled={pending} onClick={() => answer(dismissFromHint, hint.id)}>{t("hintDismiss")}</Button>
          </Row>
        </Notice>
      ))}
      {failed ? <Text error>{t("hintFailed")}</Text> : null}
    </>
  );
}
