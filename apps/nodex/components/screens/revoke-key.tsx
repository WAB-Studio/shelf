"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { revokeClaudeKey } from "@/app/actions/keys";
import { Button, Text } from "@/components/ui";

// RC-17: revokes one key; the list re-renders without it, a refusal stays beside the button.
export function RevokeKey({ id }: { id: string }) {
  const t = useTranslations("claude");
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function revoke() {
    startTransition(async () => {
      try {
        setFailed(!(await revokeClaudeKey(id)).ok);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <>
      {failed ? <Text error>{t("revokeFailed")}</Text> : null}
      <Button type="button" color="red" variant="soft" disabled={pending} onClick={revoke}>
        {pending ? t("revoking") : t("revoke")}
      </Button>
    </>
  );
}
