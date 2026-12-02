"use client";

import { EllipsisVertical, Plus, Webhook } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";

import { revokeWebhookCredentialAction } from "@/app/actions/webhook-credentials";
import { AlertChannels } from "@/components/webhooks/alert-channels";
import { BankEmails } from "@/components/webhooks/bank-emails";
import { ClaudeKey } from "@/components/webhooks/claude-key";
import { ConnectionRow, SetupDialog } from "@/components/webhooks/connection-row";
import { IphoneShortcut } from "@/components/webhooks/iphone-shortcut";
import { IphoneWidget } from "@/components/webhooks/iphone-widget";
import { WebhookCredentialDialog } from "@/components/webhooks/webhook-credential-dialog";
import { WebhooksTable } from "@/components/webhooks/webhooks-table";
import {
  Badge,
  Box,
  Button,
  Card,
  ConfirmDialog,
  CopyField,
  DropdownMenu,
  EmptyState,
  Flex,
  IconButton,
  Link,
  Panel,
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
  const [showRevoked, setShowRevoked] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);
  // The connection whose setup is open; null keeps every dialog closed.
  const [setup, setSetup] = useState<ConnectionId | null>(null);
  const [showCredentials, setShowCredentials] = useState(false);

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
        onClick={() => setShowRevoked((shown) => !shown)}
      >
        {t(showRevoked ? "hideRevoked" : "showRevoked", { count: revokedCount })}
      </Button>
    </Flex>
  );

  const now = new Date(nowIso);
  function statusOf(badge: CredentialBadge): string {
    const active = credentials.filter(
      (row) => row.revokedAt === null && credentialBadge(row.purpose, row.kind) === badge,
    );
    if (active.length === 0) return t("connections.notSet");
    const lastUsed = active.flatMap((row) => (row.lastUsedAt ? [row.lastUsedAt] : []));
    if (lastUsed.length === 0) return t("connections.unused");
    const latest = new Date(Math.max(...lastUsed.map((date) => date.getTime())));
    return t("connections.lastUse", { when: format.relativeTime(latest, now) });
  }

  const silentCount = alertChannels.filter((c) => c.status === "silent").length;
  const neverCount = alertChannels.filter((c) => c.status === "never").length;
  const alertsStatus =
    silentCount > 0
      ? t("connections.alertsSilent", { count: silentCount })
      : neverCount > 0
        ? t("connections.alertsNever", { count: neverCount })
        : t("connections.alertsOk");

  const issueButton = (
    <Button type="button" onClick={() => setIssuing("other")}>
      <Plus size={16} />
      {t("add")}
    </Button>
  );

  const rows: { id: ConnectionId; name: string; status: string; warn?: boolean; action?: string }[] = [
    { id: "bank-emails", name: t("bankEmails.heading"), status: statusOf("bank_emails") },
    { id: "android", name: t("androidHeading"), status: statusOf("android") },
    { id: "iphone", name: t("iphone.heading"), status: statusOf("iphone") },
    { id: "widget", name: t("widget.heading"), status: statusOf("widget") },
    { id: "claude", name: t("connections.claude"), status: statusOf("claude") },
    ...(alertChannels.length > 0
      ? [{ id: "alert-channels" as const, name: t("alertChannels.heading"), status: alertsStatus, warn: silentCount > 0 }]
      : []),
  ];

  const credentialsList = (
    <Flex direction="column" gap="4">
      {/* The laptop's band and table, and the phone's header and cards:
          exactly one set is displayed at any width. */}
      <Box display={{ initial: "none", lg: "block" }}>
        <Flex direction="column" gap="4">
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
                  <Card key={row.id}>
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
      <Card>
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
    </Flex>
  );

  const close = () => setSetup(null);
  const closeLabel = t("connections.close");

  return (
    <Flex direction="column" gap="4">
      <ScreenHeader title={t("title")} />

      <Panel>
        {rows.map((row) => (
          <ConnectionRow
            key={row.id}
            id={row.id}
            name={row.name}
            status={row.status}
            warn={row.warn}
            action={t("connections.setup")}
            onAction={() => setSetup(row.id)}
          />
        ))}
      </Panel>

      <Panel title={t("connections.advanced")}>
        <ConnectionRow
          id="credentials"
          name={t("connections.credentials")}
          status={t("connections.credentialsStatus", { count: activeCount })}
          action={t(showCredentials ? "connections.hide" : "connections.show")}
          onAction={() => setShowCredentials((shown) => !shown)}
        />
      </Panel>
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
          <IphoneShortcut />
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
