"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import type { ReactNode } from "react";
import { toast } from "sonner";

import {
  confirmSubscriptionAction,
  dismissSubscriptionAction,
  restoreSubscriptionAction,
} from "@/app/actions/subscriptions";
import {
  Box,
  Button,
  Card,
  DataTable,
  EmptyState,
  Flex,
  FundChip,
  RowMenu,
  ScreenHeader,
  Separator,
  Text,
  type DataColumn,
} from "@/components/ui";
import type { SubscriptionRow } from "@/db/queries/subscriptions";
import type { CurrencyCode } from "@/lib/currency";
import { civilDateToDate, todayInBogota } from "@/lib/dates";
import { useActionErrorToast } from "@/lib/use-action-toast";
import { useMoneyText } from "@/lib/use-privacy";

// The amount's right edge is one for every row: each row reserves the same action and menu tracks.
const WIDTHS = {
  date: "112px",
  name: "minmax(0, 1fr)",
  account: "230px",
  amount: "140px",
  action: "140px",
  menu: "60px",
};

/**
 * «Suscripciones» (RF-370): what HomeFund found charging again and again, soonest next charge first. A detected one
 * offers «Confirmar», which makes it a rule of «Lo que viene»; any can be dismissed, with «Deshacer» in the toast.
 */
export function SubscriptionsScreen({ subscriptions }: { subscriptions: SubscriptionRow[] }) {
  const t = useTranslations("subscriptions");
  const tKey = useTranslations();
  const format = useFormatter();
  const locale = useLocale();
  const moneyText = useMoneyText();
  const onActionError = useActionErrorToast();
  const today = todayInBogota();

  const confirm = useAction(confirmSubscriptionAction, {
    onSuccess: () => toast.success(t("confirmed")),
    onError: onActionError,
  });
  const restore = useAction(restoreSubscriptionAction, { onError: onActionError });
  const dismiss = useAction(dismissSubscriptionAction, {
    onSuccess: ({ input }) =>
      toast.success(t("dismissed"), {
        action: { label: tKey("transactions.undo"), onClick: () => restore.execute({ id: input.id }) },
      }),
    onError: onActionError,
  });

  function dayLabel(date: string): string {
    const otherYear = date.slice(0, 4) !== today.slice(0, 4);
    return format.dateTime(civilDateToDate(date), { day: "numeric", month: "short", ...(otherYear ? { year: "numeric" } : {}) });
  }

  const money = (row: SubscriptionRow, cents: number) => moneyText(cents, row.currency as CurrencyCode, locale);

  // «Cada mes · Confirmada» and, when the last charge moved the price, «Subió · antes $38.900».
  function kindLine(row: SubscriptionRow): string {
    return [t(`cadence.${row.cadence}`), row.status === "confirmed" ? t("status.confirmed") : null].filter(Boolean).join(" · ");
  }

  function priceLine(row: SubscriptionRow): ReactNode {
    if (row.priceChange === null) return null;
    return (
      <Text size="1" color={row.priceChange === "up" ? "amber" : "gray"} wrap="nowrap">
        {t(`price.${row.priceChange}`, { before: money(row, row.previousCents) })}
      </Text>
    );
  }

  const dismissItem = (row: SubscriptionRow) => ({ key: "dismiss", label: t("act.dismiss"), onSelect: () => dismiss.execute({ id: row.id }) });
  const confirmItem = (row: SubscriptionRow) => ({ key: "confirm", label: t("act.confirm"), onSelect: () => confirm.execute({ id: row.id }) });

  const columns: DataColumn<SubscriptionRow>[] = [
    {
      key: "date",
      header: t("columns.next"),
      width: WIDTHS.date,
      cell: (row) => (
        <Text size="2" weight="bold">
          {dayLabel(row.nextExpected)}
        </Text>
      ),
    },
    {
      key: "name",
      header: t("columns.name"),
      width: WIDTHS.name,
      cell: (row) => (
        <Flex direction="column" minWidth="0">
          <Text size="2" weight="medium" truncate>
            {row.name}
          </Text>
          <Flex align="baseline" gap="2" minWidth="0">
            <Text size="1" color="gray" wrap="nowrap">
              {kindLine(row)}
            </Text>
            {priceLine(row)}
          </Flex>
        </Flex>
      ),
    },
    {
      key: "account",
      header: t("columns.account"),
      width: WIDTHS.account,
      cell: (row) => (
        <Flex align="center" gap="2" minWidth="0">
          <Text size="2" truncate>
            {row.accountName}
          </Text>
          {row.scope === "fund" && <FundChip label={tKey("fund.label")} />}
        </Flex>
      ),
    },
    {
      key: "amount",
      header: t("columns.amount"),
      width: WIDTHS.amount,
      align: "end",
      numeric: true,
      cell: (row) => (
        <Text size="2" weight="medium">
          {money(row, row.lastCents)}
        </Text>
      ),
    },
    {
      key: "action",
      header: "",
      width: WIDTHS.action,
      align: "end",
      cell: (row) =>
        row.status === "detected" && (
          <Button
            type="button"
            size="2"
            variant="surface"
            color="gray"
            loading={confirm.isPending && confirm.input?.id === row.id}
            onClick={() => confirm.execute({ id: row.id })}
          >
            {t("act.confirm")}
          </Button>
        ),
    },
    {
      key: "menu",
      header: "",
      width: WIDTHS.menu,
      align: "end",
      cell: (row) => <RowMenu rowName={row.name} items={[dismissItem(row)]} />,
    },
  ];

  // The phone has no room for a button per row: «Confirmar» leads the row's menu.
  function phoneRow(row: SubscriptionRow): ReactNode {
    return (
      <Flex align="center" gap="1">
        <Flex flexGrow="1" minWidth="0" direction="column" gap="1">
          <Flex justify="between" align="baseline" gap="3">
            <Text size="3" weight="medium">
              {row.name}
            </Text>
            <Text size="3" weight="medium" wrap="nowrap">
              {money(row, row.lastCents)}
            </Text>
          </Flex>
          <Text size="2" color="gray">
            {[dayLabel(row.nextExpected), kindLine(row), row.accountName].join(" · ")}
          </Text>
          {priceLine(row)}
        </Flex>
        <RowMenu rowName={row.name} items={row.status === "detected" ? [confirmItem(row), dismissItem(row)] : [dismissItem(row)]} />
      </Flex>
    );
  }

  return (
    <Flex direction="column" gap="4">
      <ScreenHeader title={t("title")} />

      {subscriptions.length === 0 ? (
        <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} />
      ) : (
        <>
          <Box display={{ initial: "none", lg: "block" }}>
            <DataTable label={t("title")} columns={columns} rows={subscriptions} rowKey={(row) => row.id} columnGap="16px" />
          </Box>
          <Box display={{ initial: "block", lg: "none" }}>
            <Card>
              <Flex direction="column" gap="2">
                {subscriptions.map((row, index) => (
                  <Flex key={row.id} direction="column" gap="2">
                    {index > 0 && <Separator size="4" />}
                    {phoneRow(row)}
                  </Flex>
                ))}
              </Flex>
            </Card>
          </Box>
        </>
      )}
    </Flex>
  );
}
