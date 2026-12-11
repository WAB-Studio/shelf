"use client";

import { Bell, Bot, EllipsisVertical, KeyRound, Mail, Plus, Smartphone, SquareTerminal, Webhook, LayoutDashboard } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { revokeWebhookCredentialAction } from "@/app/actions/webhook-credentials";
import { AlertChannels } from "@/components/webhooks/alert-channels";
import { BankEmails } from "@/components/webhooks/bank-emails";
import { ClaudeKey } from "@/components/webhooks/claude-key";
import { ConnectionCard, SetupDialog } from "@/components/webhooks/connection-row";
import { IphoneShortcut } from "@/components/webhooks/iphone-shortcut";
import { IphoneWidget } from "@/components/webhooks/iphone-widget";
import { WebhookCredentialDialog } from "@/components/webhooks/webhook-credential-dialog";
import { WebhooksTable } from "@/components/webhooks/webhooks-table";
import {
  Badge,
  Box,
  Button,
  Callout,
  Card,
  ConfirmDialog,
  CopyField,
  DropdownMenu,
  EmptyState,
  Flex,
  Grid,
  IconButton,
  Link,
  ScreenHeader,
  Text,
} from "@/components/ui";
import type {
  WebhookCredentialOptions,
  WebhookCredentialRow,
} from "@/db/queries/webhook-credentials";
import { ANDROID_APK_PATH } from "@/lib/android-app";
import type { AlertChannel } from "@/lib/alert-channels";
import { credentialBadge, type CredentialBadge, type CredentialKind } from "@/lib/validation/webhook";
import { scopedCategoryName } from "@/lib/fund/category-names";
import { TIME_ZONE } from "@/lib/locales";
import { useKeptFold } from "@/lib/kept-ui";
import { useActionErrorToast } from "@/lib/use-action-toast";

type ConnectionId = "bank-emails" | "android" | "iphone" | "widget" | "claude" | "alert-channels";

// The wire contract, not copy: these keys and values are what the ingest route
// parses, so they stay in English in every language.
function requestSample(ingestUrl: string): string {
  return [
    `POST ${ingestUrl}`,
    "Authorization: Bearer whk_...",
    "Content-Type: application/json",
    "",
    "{",
    '  "text": "...",',
    '  "external_ref": "...",',
    '  "amount": "0",',
    '  "occurred_at": "2026-01-31",',
    '  "account_id": "...",',
    '  "direction": "expense"',
    "}",
  ].join("\n");
}

/**
 * The webhook credentials screen (RF-86). A credential is issued, read and
 * revoked here and never edited: its bearer is shown once, so changing anything
 * means revoking and issuing again. A revoked row stays listed with its badge,
 * so a person sees the revocation took effect.
 */
export function WebhooksScreen({
  credentials,
  options,
  ingestUrl,
  mcpUrl,
  widgetScript,
  widgetScriptUrl,
  oauthLine,
  inboundDomain,
  apkReady,
  alertChannels,
  nowIso,
}: {
  credentials: WebhookCredentialRow[];
  options: WebhookCredentialOptions;
  ingestUrl: string;
  mcpUrl: string;
  // RF-326: the widget's Scriptable script and the address that serves it.
  widgetScript: string;
  widgetScriptUrl: string;
  oauthLine: string | null;
  // RF-187: where Resend Inbound receives; null hides the forwarding way.
  inboundDomain: string | null;
  apkReady: boolean;
  // RF-251: the account-by-account state of the alerts, and the instant it was read.
  alertChannels: AlertChannel[];
  nowIso: string;
}) {
  const t = useTranslations("webhooks");
  // Root-scoped: `common`'s labels are full catalogue paths.
  const tKey = useTranslations();
  const format = useFormatter();
  const locale = useLocale();

  // The kind the dialog opens on; null keeps it closed.
  const [issuing, setIssuing] = useState<CredentialKind | null>(null);
  const [showRevoked, setShowRevoked] = useKeptFold("connections.revoked");
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);
  // The connection whose setup is open; null keeps every dialog closed.
  const [setup, setSetup] = useState<ConnectionId | null>(null);
  const [showCredentials, setShowCredentials] = useKeptFold("connections.credentials");

  const onActionError = useActionErrorToast();

  const revoke = useAction(revokeWebhookCredentialAction, {
    onSuccess() {
      toast.success(t("revokeDone"));
      setRevokeTarget(null);
    },
    onError: onActionError,
  });

  const accountNames = new Map(options.accounts.map((a) => [a.id, a.name]));
  const categoryNames = new Map(
    options.categories.map((c) => [
      c.id,
      scopedCategoryName(c.name, c.scope, (name) =>
        tKey("categories.scopedName", { name }),
      ),
    ]),
  );

  function formatDate(value: Date): string {
    return format.dateTime(value, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: TIME_ZONE,
    });
  }

  // A default the caller can no longer read — an archived account, another
  // scope's category — drops its line rather than showing a raw id.
  function defaultLines(row: WebhookCredentialRow): string[] {
    const lines: string[] = [];
    const account = row.defaultAccountId && accountNames.get(row.defaultAccountId);
    const category =
      row.defaultCategoryId && categoryNames.get(row.defaultCategoryId);
    if (account) lines.push(t("defaultAccount", { name: account }));
    if (category) lines.push(t("defaultCategory", { name: category }));
    return lines;
  }

  // Revoked keys stay out of the way until asked for; the count says what is behind the toggle.
  const revokedCount = credentials.filter((row) => row.revokedAt !== null).length;
  const visible = showRevoked
    ? credentials
    : credentials.filter((row) => row.revokedAt === null);
  const activeCount = credentials.length - revokedCount;

  const revokedToggle = revokedCount > 0 && (
    <Flex>
      <Button
        type="button"
        variant="ghost"
        color="gray"
        onClick={() => setShowRevoked(!showRevoked)}
      >
        {t(showRevoked ? "hideRevoked" : "showRevoked", { count: revokedCount })}
      </Button>
    </Flex>
  );

  const now = new Date(nowIso);
  // Connected while a live credential of its kind exists; the detail says when it last worked.
  function stateOf(badge: CredentialBadge): { connected: boolean; detail: string | null } {
    const active = credentials.filter(
      (row) => row.revokedAt === null && credentialBadge(row.purpose, row.kind) === badge,
    );
    if (active.length === 0) return { connected: false, detail: null };
    const lastUsed = active.flatMap((row) => (row.lastUsedAt ? [row.lastUsedAt] : []));
    if (lastUsed.length === 0) return { connected: true, detail: t("connections.unused") };
    const latest = new Date(Math.max(...lastUsed.map((date) => date.getTime())));
    return { connected: true, detail: t("connections.lastUse", { when: format.relativeTime(latest, now) }) };
  }

  const silentCount = alertChannels.filter((c) => c.status === "silent").length;
  const neverCount = alertChannels.filter((c) => c.status === "never").length;
  const alertsStatus =
    silentCount > 0
      ? t("connections.alertsSilent", { count: silentCount })
      : t("connections.alertsNever", { count: neverCount });

  const issueButton = (
    <Button type="button" onClick={() => setIssuing("other")}>
      <Plus size={16} />
      {t("add")}
    </Button>
  );

  const cards: { id: Exclude<ConnectionId, "alert-channels">; icon: ReactNode; name: string; badge: CredentialBadge }[] = [
    { id: "bank-emails", icon: <Mail size={20} />, name: t("bankEmails.heading"), badge: "bank_emails" },
    { id: "android", icon: <Smartphone size={20} />, name: t("androidHeading"), badge: "android" },
    { id: "iphone", icon: <SquareTerminal size={20} />, name: t("iphone.heading"), badge: "iphone" },
    { id: "widget", icon: <LayoutDashboard size={20} />, name: t("widget.heading"), badge: "widget" },
    { id: "claude", icon: <Bot size={20} />, name: t("connections.claude"), badge: "claude" },
  ];

  const credentialsList = (
    <>
      {/* The laptop's band and table, and the phone's header and cards:
          exactly one set is displayed at any width. */}
      <Box display={{ initial: "none", lg: "block" }}>
        <Flex direction="column" gap="5">
          <ScreenHeader
            title={t("connections.credentials")}
            meta={t("listMeta", { count: activeCount })}
            actions={credentials.length > 0 && issueButton}
          />

          <WebhooksTable
            rows={visible}
            empty={
              visible.length === 0 ? (
                <EmptyState
                  icon={<Webhook size={40} />}
                  title={t("emptyTitle")}
                  description={t("emptyDescription")}
                  action={issueButton}
                />
              ) : undefined
            }
            onRevoke={(row) => setRevokeTarget(row.id)}
          />
          {revokedToggle}
        </Flex>
      </Box>

      <Box display={{ initial: "block", lg: "none" }}>
        <Flex direction="column" gap="4">
          {credentials.length > 0 && <Flex>{issueButton}</Flex>}
          {visible.length === 0 ? (
            <EmptyState
              icon={<Webhook size={40} />}
              title={t("emptyTitle")}
              description={t("emptyDescription")}
              action={issueButton}
            />
          ) : (
            <Flex direction="column" gap="2">
              {visible.map((row) => {
                const lines = defaultLines(row);
                return (
                  <Card key={row.id} size="3">
                    <Flex justify="between" align="start" gap="3">
                      <Flex direction="column" minWidth="0">
                        <Flex align="center" gap="2" wrap="wrap">
                          <Text weight="medium" truncate>
                            {row.name}
                          </Text>
                          <Badge color="blue" variant="soft">
                            {t(`kind.${credentialBadge(row.purpose, row.kind)}`)}
                          </Badge>
                          {row.revokedAt !== null && (
                            <Badge color="gray">{t("revokedBadge")}</Badge>
                          )}
                        </Flex>
                        <Text size="2" color="gray">
                          {t("deliveries30", { count: row.deliveriesLast30Days })}
                        </Text>
                        <Text size="2" color="gray">
                          {t("rateLimit", { count: row.rateLimitPerMin })}
                        </Text>
                        {lines.length === 0 ? (
                          <Text size="2" color="gray">
                            {t("defaultsNone")}
                          </Text>
                        ) : (
                          lines.map((line) => (
                            <Text key={line} size="2" color="gray">
                              {line}
                            </Text>
                          ))
                        )}
                        <Text size="2" color="gray">
                          {row.lastUsedAt
                            ? t("lastUsed", { date: formatDate(row.lastUsedAt) })
                            : t("neverUsed")}
                        </Text>
                        <Text size="2" color="gray">
                          {t("issuedOn", { date: formatDate(row.createdAt) })}
                        </Text>
                      </Flex>
                      {/* A revoked credential has nothing left to act on. */}
                      {row.revokedAt === null && (
                        <DropdownMenu.Root>
                          <DropdownMenu.Trigger>
                            <IconButton
                              type="button"
                              variant="ghost"
                              color="gray"
                              size="3"
                              aria-label={tKey("common.actionsFor", {
                                name: row.name,
                              })}
                            >
                              <EllipsisVertical size={16} />
                            </IconButton>
                          </DropdownMenu.Trigger>
                          <DropdownMenu.Content>
                            <DropdownMenu.Item
                              color="red"
                              onSelect={() => setRevokeTarget(row.id)}
                            >
                              {t("revoke")}
                            </DropdownMenu.Item>
                          </DropdownMenu.Content>
                        </DropdownMenu.Root>
                      )}
                    </Flex>
                  </Card>
                );
              })}
            </Flex>
          )}
          {revokedToggle}
        </Flex>
      </Box>

      {/* Shown even with no credential: a person reads what a delivery looks
          like before deciding to issue one. */}
      <Card size="3">
        <Flex direction="column" gap="4">
          <CopyField
            id="webhook-endpoint-url"
            label={t("endpointHeading")}
            value={ingestUrl}
            copyLabel={t("copy")}
            copiedLabel={t("copied")}
            failedLabel={t("copyFailed")}
          />
          <CopyField
            id="webhook-endpoint-request"
            label={t("endpointRequestLabel")}
            value={requestSample(ingestUrl)}
            copyLabel={t("copy")}
            copiedLabel={t("copied")}
            failedLabel={t("copyFailed")}
            multiline
          />
          <Text size="2" color="gray">
            {t("endpointFieldsDescription")}
          </Text>
        </Flex>
      </Card>
    </>
  );

  const close = () => setSetup(null);
  const closeLabel = t("connections.close");

  return (
    <Flex direction="column" gap="5">
      <ScreenHeader title={t("title")} />

      {/* RF-251: the alerts are a check, not a connection; they speak only when something is wrong. */}
      {(silentCount > 0 || (neverCount > 0 && cards.some((card) => stateOf(card.badge).connected))) && (
        <Callout.Root color="orange" id="alert-channels">
          <Callout.Icon>
            <Bell size={16} />
          </Callout.Icon>
          <Flex align="center" justify="between" gap="3" wrap="wrap" width="100%">
            <Callout.Text>{alertsStatus}</Callout.Text>
            <Button type="button" variant="soft" color="orange" onClick={() => setSetup("alert-channels")}>
              {t("connections.alertsOpen")}
            </Button>
          </Flex>
        </Callout.Root>
      )}

      <Grid columns={{ initial: "1", sm: "2", lg: "3" }} gap="4">
        {cards.map((card) => {
          const { connected, detail } = stateOf(card.badge);
          return (
            <ConnectionCard
              key={card.id}
              id={card.id}
              icon={card.icon}
              name={card.name}
              description={t(`connections.about.${card.id}`)}
              connected={connected}
              stateLabel={t("connections.on")}
              detail={detail}
              action={t(connected ? "connections.open" : "connections.setup")}
              onAction={() => setSetup(card.id)}
            />
          );
        })}
      </Grid>

      <Flex id="credentials" align="center" gap="3" wrap="wrap">
        <Flex align="center" gap="2">
          <KeyRound size={16} />
          <Text size="2" color="gray">
            {t("connections.credentialsLine", { count: activeCount })}
          </Text>
        </Flex>
        <Button type="button" variant="ghost" color="gray" onClick={() => setShowCredentials(!showCredentials)}>
          {t(showCredentials ? "connections.hide" : "connections.show")}
        </Button>
      </Flex>
      {showCredentials && credentialsList}

      {setup === "bank-emails" && (
        <SetupDialog title={t("bankEmails.heading")} closeLabel={closeLabel} onClose={close}>
          <BankEmails
            oauthLine={oauthLine}
            inboundDomain={inboundDomain}
            onIssue={() => {
              close();
              setIssuing("bank_emails");
            }}
          />
        </SetupDialog>
      )}

      {setup === "android" && (
        <SetupDialog title={t("androidHeading")} closeLabel={closeLabel} onClose={close}>
          <Text size="2" color="gray">
            {t("androidDescription")}
          </Text>
          {apkReady ? (
            <Link href={`/${locale}${ANDROID_APK_PATH}`} download>
              {t("androidDownload")}
            </Link>
          ) : null}
          <Text size="2" color="gray">
            {apkReady ? t("androidDownloadHint") : t("androidDownloadMissing")}
          </Text>
        </SetupDialog>
      )}

      {setup === "iphone" && (
        <SetupDialog title={t("iphone.heading")} closeLabel={closeLabel} onClose={close}>
          <IphoneShortcut ingestUrl={ingestUrl} />
        </SetupDialog>
      )}

      {setup === "widget" && (
        <SetupDialog title={t("widget.heading")} closeLabel={closeLabel} onClose={close}>
          <IphoneWidget script={widgetScript} scriptUrl={widgetScriptUrl} />
        </SetupDialog>
      )}

      {/* RF-144: the same key opens HomeFund to Claude, which reads and imports through `/mcp`. */}
      {setup === "claude" && (
        <SetupDialog title={t("mcpHeading")} closeLabel={closeLabel} onClose={close}>
          <CopyField
            id="webhook-mcp-url"
            label={t("endpointUrlLabel")}
            value={mcpUrl}
            copyLabel={t("copy")}
            copiedLabel={t("copied")}
            failedLabel={t("copyFailed")}
          />
          <Text size="2" color="gray">
            {t("mcpDescription")}
          </Text>
          <ClaudeKey />
        </SetupDialog>
      )}

      {setup === "alert-channels" && (
        <SetupDialog title={t("alertChannels.heading")} closeLabel={closeLabel} onClose={close}>
          <AlertChannels channels={alertChannels} nowIso={nowIso} />
        </SetupDialog>
      )}

      <WebhookCredentialDialog
        open={issuing !== null}
        initialKind={issuing ?? "other"}
        onOpenChange={(open) => {
          if (!open) setIssuing(null);
        }}
        options={options}
        ingestUrl={ingestUrl}
        inboundDomain={inboundDomain}
      />

      {revokeTarget !== null && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setRevokeTarget(null);
          }}
          title={t("revokeTitle")}
          description={t("revokeDescription")}
          confirmLabel={t("revoke")}
          cancelLabel={tKey("common.cancel")}
          tone="danger"
          pending={revoke.isPending}
          onConfirm={() => revoke.execute({ id: revokeTarget })}
        />
      )}
    </Flex>
  );
}
