"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { revokeClaudeKey } from "@/app/actions/keys";
import { Button, Modal, Row, Text } from "@/components/ui";

// RC-17: «Revocar» asks first, naming the key; the list re-renders without it, a refusal stays beside the button.
export function RevokeKey({ id, name }: { id: string; name: string }) {
  const t = useTranslations("claude");
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function revoke() {
    startTransition(async () => {
      try {
        const result = await revokeClaudeKey(id);
        setFailed(!result.ok);
        if (result.ok) setAsking(false);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <>
      {failed && !asking ? <Text error>{t("revokeFailed")}</Text> : null}
      <Button type="button" color="red" variant="soft" disabled={pending} onClick={() => { setFailed(false); setAsking(true); }}>
        {t("revoke")}
      </Button>
      <Modal open={asking} onClose={() => setAsking(false)} title={t("revokeTitle", { name })} description={t("revokeText")}>
        {failed ? <Text error>{t("revokeFailed")}</Text> : null}
        <Row>
          <Button type="button" color="red" disabled={pending} onClick={revoke}>
            {pending ? t("revoking") : t("revoke")}
          </Button>
          <Button type="button" variant="soft" onClick={() => setAsking(false)}>
            {t("cancel")}
          </Button>
        </Row>
      </Modal>
    </>
  );
}
