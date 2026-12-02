import { getTranslations } from "next-intl/server";

import { getReader } from "@/lib/session";
import { AccountPanel } from "@/components/account/account-panel";
import { DEVICES_SLOT_ID } from "@/components/account/devices-slot";
import { AccountTabs, TabBody } from "@/components/account/tab-body";
import { AccountInfo } from "@/components/account/account-info";
import { PageTitle, Card, Flex, MetaLabel, Page, Panels, NexusLink, Separator, Text, ThemeChoice } from "@/components/ui";

// RL-49: `app/auth/confirm/route.ts` sends a failed link here as
// `?error=linkTimeout` (the gateway never answered) or `?error=linkInvalid`
// (the link is genuinely spent or expired). Anything else is no failure.
type LinkFailure = "linkTimeout" | "linkInvalid" | "linkOtherBrowser" | null;

function resolveLinkFailure(raw: string | string[] | undefined): LinkFailure {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "linkTimeout" || value === "linkInvalid" || value === "linkOtherBrowser" ? value : null;
}

// Server-rendered shell alone, like `/registro`: `getReader()` reads the
// verified claims with no round trip to Postgres, so a signed-out visit
// opens no connection at all — the panel below is the only thing that ever
// calls `/api/devices` or `/api/log/sync`, and only once a reader exists
// (RNL-09). No `useDictionary` here: this screen never resolves a word
// (RNL-08). Two panels from 1280px: the account and its credits on the left, the devices list on the right.
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[]; error?: string | string[] }>;
}) {
  const [t, tTheme, reader, { tab: rawTab, error: rawError }] = await Promise.all([
    getTranslations("account"),
    getTranslations("theme"),
    getReader(),
    searchParams,
  ]);
  const tab = rawTab === "info" ? "info" : "account";
  const linkFailure = resolveLinkFailure(rawError);

  return (
    <Page measure="panels">
      <Panels
        top={
          <>
            <PageTitle>{t("title")}</PageTitle>
            <AccountTabs />
          </>
        }
        side={<div id={DEVICES_SLOT_ID} />}
        sideOnPhone={false}
      >
        {linkFailure && tab === "account" && (
          // No red in this palette (docs/wordbook/DESIGN.md "Failure"): a
          // hairline sets the break off, the title in full-weight ink, the
          // reason muted below it. No retry button of its own — the email
          // form right below is the retry.
          <Flex direction="column" gap="3" align="start">
            <Separator size="4" />
            <Text size="2" weight="bold">
              {t(`errors.${linkFailure}Title`)}
            </Text>
            <Text size="2" muted>
              {t(
                linkFailure === "linkOtherBrowser" && reader
                  ? "errors.linkOtherBrowserSignedInBody"
                  : `errors.${linkFailure}Body`,
              )}
            </Text>
          </Flex>
        )}

        <Card>
          <TabBody account={<AccountPanel reader={reader} />} info={<AccountInfo />} />
        </Card>

        {/* The bar holds no fourth item: on the phone the way up to Nexus sits here too, above the theme so it clears the fixed bar; the sidebar's foot carries it from 1024px. */}
        <Flex display={{ initial: "flex", md: "none" }}>
          <NexusLink />
        </Flex>

        {/* RNL-07 on the phone: the bar has no foot, so the theme lives here; the sidebar carries it from 1024px. */}
        <Flex direction="column" gap="2" align="start" display={{ initial: "flex", md: "none" }}>
          <MetaLabel>{tTheme("label")}</MetaLabel>
          <ThemeChoice />
        </Flex>      </Panels>
    </Page>
  );
}
