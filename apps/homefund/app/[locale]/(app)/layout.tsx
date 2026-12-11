import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { AppHeader } from "@/components/fund/app-header";
import { InstallHint } from "@/components/fund/install-hint";
import { PrivacyToggle } from "@/components/fund/privacy-toggle";
import { AppTabs } from "@/components/fund/app-tabs";
import { MovementEntryProvider } from "@/components/transactions/movement-entry-provider";
import { AppMark, Box, ButtonLink, EmptyState, Flex, Heading, Page } from "@/components/ui";
import { getShellSummary } from "@/db/queries/app-shell";
import { getTransactionFormOptions } from "@/db/queries/transaction-form";
import { requireUser, withSharedTransaction } from "@/db/session";
import { routing } from "@/i18n/routing";
import { readKeepSignedIn } from "@/lib/auth/keep-signed-in";
import { readHiddenCookie } from "@/lib/privacy-server";
import { PrivacyProvider } from "@/lib/use-privacy";

// Written by `proxy.ts` under this name, on every request it matches.
const PATHNAME_HEADER = "x-pathname";

/**
 * The routes that presume a fund, listed here instead of guarded in their own
 * page. `loading.tsx` wraps every page of this group in a Suspense boundary, so a
 * page cannot refuse before it streams. This layout is the one place that knows the
 * route and the caller's fund together, and it answers inside the app's frame with a
 * sentence and the way to make a fund, never a bare 404.
 */
const GROUP_ONLY_ROUTES = ["/settings/members", "/settings/group"];

// The path without its locale, which is how the list above is written.
function routeOf(pathname: string, locale: string): string {
  const route = pathname.startsWith(`/${locale}`)
    ? pathname.slice(locale.length + 1)
    : pathname;

  return route.length > 1 && route.endsWith("/") ? route.slice(0, -1) : route;
}

/**
 * The signed-in shell. The route group carries the guard, so every route added
 * under it inherits it without a second check. There is no fund to switch (RF-55):
 * the caller's optional group is resolved once here and named in the shell.
 *
 * The header owns navigation from `sm` up and the bottom bar owns it below; the
 * two never render together.
 */
export default async function AppLayout(props: LayoutProps<"/[locale]">) {
  const { locale } = await props.params;
  if (!hasLocale(routing.locales, locale)) notFound();


  // The proxy already redirected an anonymous visitor; this is what enforces it.
  // Quick-entry options are fetched here so every route opens the sheet or form
  // without a second round trip (RF-22).
  const [user, [options, summary], t, tNav, requestHeaders, keepSignedIn, amountsHidden] = await Promise.all([
    requireUser(),
    // One transaction for both reads: the pool holds eight connections.
    withSharedTransaction(() => Promise.all([getTransactionFormOptions(), getShellSummary()])),
    getTranslations("common"),
    getTranslations("nav"),
    headers(),
    // Both Ajustes sheets hold the select (RF-190).
    readKeepSignedIn(),
    readHiddenCookie(),
  ]);

  const group = summary.group;

  // RF-55: a personal-only caller reaches every other screen, and this refusal
  // rides the group already read above rather than a second query. The page keeps
  // its own check: without the header there is nothing to match, and the screen
  // still refuses — over a 200, as it does today.
  const route = routeOf(requestHeaders.get(PATHNAME_HEADER) ?? "", locale);
  const needsGroup = GROUP_ONLY_ROUTES.some(
    (one) => route === one || route.startsWith(`${one}/`),
  );
  const withoutFund = !group && needsGroup;

  const fundName = group?.name ?? t("appName");
  const personName = summary.memberName ?? user.email.split("@")[0];

  return (
    <PrivacyProvider hidden={amountsHidden}>
      <MovementEntryProvider options={options}>
        <Flex direction="column" flexGrow="1">
          <AppHeader
            appName={t("appName")}
            hasGroup={group !== null}
            personName={personName}
            personHint={
              summary.role
                ? tNav("personHintRole", {
                    role: tNav(summary.role === "leader" ? "roleLeader" : "roleMember"),
                  })
                : tNav("personHint")
            }
            pendingCount={summary.inboxPending}
            keepSignedIn={keepSignedIn}
          />
          <Flex direction="column" flexGrow="1" minWidth="0">
            {/* The header names the app from `sm` up, so this bar is the phone's alone. */}
            <Box display={{ initial: "block", sm: "none" }}>
              <Flex asChild align="center" gap="3" px="4" pt="4" pb="1">
                <header>
                  <AppMark size={28} />
                  <Flex flexGrow="1" minWidth="0">
                    <Heading as="h2" size="5" truncate>
                      {fundName}
                    </Heading>
                  </Flex>
                  <PrivacyToggle />
                </header>
              </Flex>
            </Box>
            <InstallHint />
            {withoutFund ? (
              <Page>
                <EmptyState
                  title={t("noFundTitle")}
                  description={t("noFundBody")}
                  action={
                    <ButtonLink href="/onboarding" mt="2">
                      {tNav("createFund")}
                    </ButtonLink>
                  }
                />
              </Page>
            ) : (
              props.children
            )}
          </Flex>
        </Flex>
        <Box display={{ initial: "block", sm: "none" }}>
          <AppTabs
            hasGroup={group !== null}
            inboxCount={summary.inboxPending}
            keepSignedIn={keepSignedIn}
          />
        </Box>
      </MovementEntryProvider>
    </PrivacyProvider>
  );
}
