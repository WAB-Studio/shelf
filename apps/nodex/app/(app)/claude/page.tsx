import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { ConnectClaudeCode } from "@/components/screens/connect-claude-code";
import { RevokeKey } from "@/components/screens/revoke-key";
import { ButtonLink, Command, CopyButton, ListRow, NoteRow, Page, PageHeader, Stack, Text } from "@/components/ui";
import { env } from "@/lib/env";
import { listKeys } from "@/lib/keys";
import { agoUnit } from "@/lib/notes/ago";
import { listReveals } from "@/lib/secrets/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("connections") };
}

// The reveals shown here; «Ver todas» opens the last 50.
const RECENT_REVEALS = 5;

// RC-17, RC-44: the connections Claude reads and writes through, the connector address for claude.ai, a key by hand, and the
// latest secret reads.
export default async function ConnectionsPage() {
  const [t, tReveals, nav, format, keys, reveals] = await Promise.all([
    getTranslations("claude"),
    getTranslations("reveals"),
    getTranslations("nav"),
    getFormatter(),
    listKeys(),
    listReveals(RECENT_REVEALS),
  ]);
  const site = env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  const now = new Date();
  const ago = (from: Date) => format.relativeTime(from, { now, unit: agoUnit(from, now) });

  return (
    <Page>
      <PageHeader title={nav("connections")} meta={t("intro")} />
      <Stack>
        {keys.length === 0 ? <Text>{t("none")}</Text> : null}
        {keys.map((key) => (
          <ListRow
            key={key.id}
            title={key.name}
            meta={t("meta", { created: ago(key.createdAt), used: key.lastUsedAt ? t("lastUsed", { when: ago(key.lastUsedAt) }) : t("neverUsed") })}
            action={<RevokeKey id={key.id} name={key.name} />}
          />
        ))}
      </Stack>
      <Stack>
        <Text>{t("connectorLabel")}</Text>
        <Command>{`${site}/mcp`}</Command>
        <CopyButton text={`${site}/mcp`} label={t("copy")} copiedLabel={t("copied")} failedLabel={t("copyFailed")} />
        <ConnectClaudeCode site={site} />
      </Stack>
      <Stack>
        <Text>{t("revealsRecent")}</Text>
        {reveals.length === 0 ? <Text>{tReveals("none")}</Text> : null}
        {reveals.map((reveal) => (
          <NoteRow
            key={reveal.id}
            href={`/notas/${reveal.noteId}`}
            title={reveal.label}
            meta={tReveals("meta", {
              note: reveal.noteTitle,
              reader: reveal.source === "web" ? tReveals("web") : tReveals(reveal.revoked ? "revoked" : "claude", { via: reveal.via ?? "" }),
              when: ago(reveal.revealedAt),
            })}
            tags={[]}
          />
        ))}
        <div>
          <ButtonLink href="/claude/lecturas">{t("revealsAll")}</ButtonLink>
        </div>
      </Stack>
    </Page>
  );
}
