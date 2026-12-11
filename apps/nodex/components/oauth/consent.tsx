"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { approveConsent, denyConsent, type ConsentResult } from "@/app/actions/oauth";
import { Brand, Button, Lines, Row, Stack, Text, Title } from "@/components/ui";
import type { AuthorizationRequest } from "@repo/mcp-oauth/authorize";
import { returnHost } from "@repo/mcp-oauth/return-host";

const MAY = ["read", "search", "write", "diary"] as const;
const NEVER = ["delete", "trash", "connections", "secrets"] as const;

// RC-16: what Claude may and may never do, and the host the person returns to.
export function Consent({ request }: { request: AuthorizationRequest }) {
  const t = useTranslations("consent");
  const common = useTranslations("common");
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(false);
  const [chosen, setChosen] = useState<"allow" | "deny" | null>(null);

  function answer(choice: "allow" | "deny", action: (input: unknown) => Promise<ConsentResult>) {
    setChosen(choice);
    setFailed(false);
    startTransition(async () => {
      try {
        const result = await action(request);
        if (!result.ok) return setFailed(true);
        // Leaves the app: the client's own address, never a route of this one.
        setDone(true);
        window.location.assign(result.redirectTo);
      } catch {
        setFailed(true);
      }
    });
  }

  const working = pending || done;

  return (
    <Stack>
      <Brand name={common("brand")} label={common("mark")} />
      <Title>{t("heading")}</Title>
      <Text>{t("returnsTo", { host: returnHost(request.redirect_uri) })}</Text>
      <Text>{t("mayLabel")}</Text>
      <Lines lines={MAY.map((key) => t(`may.${key}`))} />
      <Text>{t("neverLabel")}</Text>
      <Lines lines={NEVER.map((key) => t(`never.${key}`))} />
      {failed ? <Text error>{t("failed")}</Text> : null}
      <Row>
        <Button type="button" disabled={working} loading={working && chosen === "allow"} onClick={() => answer("allow", approveConsent)}>{t("allow")}</Button>
        <Button type="button" variant="soft" disabled={working} loading={working && chosen === "deny"} onClick={() => answer("deny", denyConsent)}>{t("deny")}</Button>
      </Row>
    </Stack>
  );
}
