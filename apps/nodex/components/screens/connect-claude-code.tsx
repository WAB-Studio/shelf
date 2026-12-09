"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { mintClaudeCodeKey, type MintResult } from "@/app/actions/keys";
import { Button, Command, CopyButton, Details, Field, Form, Row, Text } from "@/components/ui";
import { claudeCodeCommand, keyNameSchema } from "@/lib/key-format";

// RC-17: mints a key by hand and shows it once, inside the command that uses it.
export function ConnectClaudeCode({ site }: { site: string }) {
  const t = useTranslations("claude");
  const [name, setName] = useState(t("defaultName"));
  const [failure, setFailure] = useState<Extract<MintResult, { ok: false }>["error"] | null>(null);
  const [command, setCommand] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function mint(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!keyNameSchema.safeParse(name).success) return setFailure("nameInvalid");
    startTransition(async () => {
      try {
        const result = await mintClaudeCodeKey(name);
        setFailure(result.ok ? null : result.error);
        if (result.ok) setCommand(claudeCodeCommand(site, result.key));
      } catch {
        setFailure("mintFailed");
      }
    });
  }

  return (
    <Details summary={t("connectCode")}>
      {command === null ? (
        <Form onSubmit={mint}>
          <Text>{t("connectCodeIntro")}</Text>
          <Field label={t("keyName")} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
          {failure ? <Text error>{t(failure)}</Text> : null}
          <Row>
            <Button type="submit" disabled={pending}>{pending ? t("minting") : t("mint")}</Button>
          </Row>
        </Form>
      ) : (
        <>
          <Text>{t("shownOnce")}</Text>
          <Command>{command}</Command>
          <Row>
            <CopyButton text={command} label={t("copy")} copiedLabel={t("copied")} failedLabel={t("copyFailed")} />
          </Row>
        </>
      )}
    </Details>
  );
}
