import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { ConnectClaudeCode } from "@/components/screens/connect-claude-code";
import { RevokeKey } from "@/components/screens/revoke-key";
import { ButtonLink, Command, CopyButton, ListRow, Stack, Text, Title } from "@/components/ui";
import { env } from "@/lib/env";
import { listKeys } from "@/lib/keys";
import { agoUnit } from "@/lib/notes/ago";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("connections") };
}

// RC-17: the connections Claude reads and writes through, the connector address for claude.ai, and a key by hand.
export default async function ClaudePage() {
  const [t, nav, format, keys] = await Promise.all([getTranslations("claude"), getTranslations("nav"), getFormatter(), listKeys()]);
  const site = env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  const now = new Date();
  const ago = (from: Date) => format.relativeTime(from, { now, unit: agoUnit(from, now) });

  return (
    <Stack>
      <Title>{nav("connections")}</Title>
      <Text>{t("intro")}</Text>
      {keys.length === 0 ? <Text>{t("none")}</Text> : null}
      {keys.map((key) => (
        <ListRow
          key={key.id}
          title={key.name}
          meta={t("meta", { created: ago(key.createdAt), used: key.lastUsedAt ? t("lastUsed", { when: ago(key.lastUsedAt) }) : t("neverUsed") })}
          action={<RevokeKey id={key.id} />}
        />
      ))}
      <Text>{t("connectorLabel")}</Text>
      <Command>{`${site}/mcp`}</Command>
      <CopyButton text={`${site}/mcp`} label={t("copy")} copiedLabel={t("copied")} failedLabel={t("copyFailed")} />
      <ConnectClaudeCode site={site} />
      <ButtonLink href="/claude/lecturas">{t("revealsLink")}</ButtonLink>
    </Stack>
  );
}
