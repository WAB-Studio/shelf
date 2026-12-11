import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { ConnectClaudeCode } from "@/components/screens/connect-claude-code";
import { RevokeKey } from "@/components/screens/revoke-key";
import { ThemeSwitch } from "@/components/screens/theme-switch";
import { ButtonLink, Command, CopyButton, ListRow, LogLine, LogList, Page, PageHeader, Row, SectionLabel, Stack, Text } from "@/components/ui";
import { env } from "@/lib/env";
import { listKeys } from "@/lib/keys";
import { agoUnit } from "@/lib/notes/ago";
import { listReveals } from "@/lib/secrets/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("connections") };
}

// The reveals shown here; «Ver todas» shows when there are more and opens the last 50.
const RECENT_REVEALS = 5;

// RC-17, RC-44, RC-98: the connections Claude reads and writes through, the connector address for claude.ai, a key by hand, and the
// latest secret reads; on the phone, the theme.
export default async function ConnectionsPage() {
  const [t, tReveals, tExport, nav, format, keys, reveals] = await Promise.all([
    getTranslations("claude"),
    getTranslations("reveals"),
    getTranslations("export"),
    getTranslations("nav"),
    getFormatter(),
    listKeys(),
    listReveals(RECENT_REVEALS + 1),
  ]);
  const site = env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  const now = new Date();
  const ago = (from: Date) => format.relativeTime(from, { now, unit: agoUnit(from, now) });

  // One log line per read; a read the key was revoked over says so in amber.
  const line = (reveal: (typeof reveals)[number]) =>
    reveal.revoked ? (
      <LogLine key={reveal.id} blocked href={`/notas/${reveal.noteId}`} title={tReveals("blocked", { via: reveal.via ?? "" })} meta={tReveals("blockedMeta", { note: reveal.noteTitle, when: ago(reveal.revealedAt) })} />
    ) : (
      <LogLine
        key={reveal.id}
        href={`/notas/${reveal.noteId}`}
        title={reveal.label}
        meta={tReveals("meta", { note: reveal.noteTitle, reader: reveal.source === "web" ? tReveals("web") : tReveals("claude", { via: reveal.via ?? "" }), when: ago(reveal.revealedAt) })}
      />
    );

  return (
    <Page>
      <PageHeader title={nav("connections")} meta={t("intro")} actions={<ThemeSwitch phone />} />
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
        <SectionLabel>{t("connector")}</SectionLabel>
        <Row>
          <Command>{`${site}/mcp`}</Command>
          <CopyButton text={`${site}/mcp`} label={t("copy")} copiedLabel={t("copied")} failedLabel={t("copyFailed")} />
        </Row>
        <ConnectClaudeCode site={site} />
      </Stack>
      <Stack>
        <SectionLabel>{t("revealsRecent")}</SectionLabel>
        {reveals.length === 0 ? <Text>{tReveals("none")}</Text> : <LogList>{reveals.slice(0, RECENT_REVEALS).map(line)}</LogList>}
        {reveals.length > RECENT_REVEALS ? (
          <Row>
            <ButtonLink href="/claude/lecturas">{t("revealsAll")}</ButtonLink>
          </Row>
        ) : null}
      </Stack>
      <Stack>
        <SectionLabel>{t("backup")}</SectionLabel>
        <Row>
          <ButtonLink download href="/exportar/descargar">{tExport("download")}</ButtonLink>
        </Row>
      </Stack>
    </Page>
  );
}
