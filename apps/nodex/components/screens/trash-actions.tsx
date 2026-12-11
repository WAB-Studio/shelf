"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { purge, restore } from "@/app/actions/notes";
import { Button, ButtonLink, Form, Modal, Row, Text } from "@/components/ui";
import { useProblems } from "./problems";

// RC-08: «Restaurar» and «Eliminar para siempre», the second asking with the note's name. On the note's own page (`leaves`)
// restoring opens the note and deleting returns to Papelera, since the page itself is gone.
export function TrashActions({ id, title, leaves }: { id: string; title: string; leaves?: boolean }) {
  const t = useTranslations("trash");
  const router = useRouter();
  const problems = useProblems();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [takenBy, setTakenBy] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: typeof restore | typeof purge, then: () => void) {
    const gone = action === restore ? `/notas/${id}` : "/papelera";
    if (pending) return;
    startTransition(async () => {
      try {
        const result = await action(id);
        if (result.ok) {
          then();
          if (leaves) router.push(gone);
          else router.refresh();
        } else {
          setTakenBy(result.reason === "title_taken" ? result.otherId : null);
          setMessage(result.reason === "title_taken" ? t("takenBy") : problems.refusal(result));
        }
      } catch {
        setMessage(problems.refusal({ ok: false, reason: "failed", otherId: null, detail: null }));
      }
    });
  }

  return (
    <>
      <Row>
        <Button variant="soft" disabled={pending} loading={pending && !asking} onClick={() => run(restore, () => setMessage(null))}>{t("restore")}</Button>
        <Button variant="soft" color="red" disabled={pending} onClick={() => { setMessage(null); setAsking(true); }}>{t("purge")}</Button>
      </Row>
      {message && !asking ? <Text error>{message}</Text> : null}
      {takenBy && !asking ? <Row><ButtonLink href={`/notas/${takenBy}`}>{t("openTaker")}</ButtonLink></Row> : null}
      <Modal open={asking} onClose={() => setAsking(false)} title={t("purgeTitle", { title })} description={t("purgeText")}>
        <Form onSubmit={(event) => { event.preventDefault(); run(purge, () => setAsking(false)); }}>
          {message ? <Text error>{message}</Text> : null}
          <Row>
            <Button type="submit" color="red" loading={pending}>{t("purgeConfirm", { title })}</Button>
            <Button type="button" variant="soft" onClick={() => setAsking(false)}>{t("cancel")}</Button>
          </Row>
        </Form>
      </Modal>
    </>
  );
}
