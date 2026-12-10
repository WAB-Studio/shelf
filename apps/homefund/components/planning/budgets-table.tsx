"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";

import { OwnerMark } from "@/components/fund/owner-mark";
import {
  CategoryTile,
  DataTable,
  Flex,
  Money,
  Progress,
  RowMenu,
  Text,
  type DataColumn,
} from "@/components/ui";
import { budgetPercent } from "@/lib/fund/glance";
import { useMoneyText } from "@/lib/use-privacy";

// The minus U+2212 money.tsx reserves for a signed figure — this column signs
// its own, since `quedan` runs negative on an overspent budget and Money only
// ever signs by tone, never by the cents it is handed.
const MINUS = "−";

// The tracks of the Presupuestos artboard, in order.
const WIDTHS = {
  category: "220px",
  progress: "1fr",
  spent: "140px",
  limit: "140px",
  remaining: "140px",
  menu: "56px",
} as const;

/**
 * One budget the screen draws, already named: the caller resolves the category
 * title and colour, so a cell costs no lookup of its own.
 */
export type BudgetTableRow = {
  id: string;
  title: string;
  color: string | null;
  // What this row's three figures are counted in, derived by the server from
  // the budget's account, fund or owner (RF-121).
  currency: string;
  spentCents: number;
  limitCents: number;
  remainingCents: number;
  period: "weekly" | "monthly" | "yearly";
  thresholdPct: number;
  overThreshold: boolean;
  overspent: boolean;
  // Another member's personal budget: named by its owner, with no menu.
  foreignOwner: boolean;
  ownerName: string | null;
};

/**
 * The dense Presupuestos of the desktop design (RF-160, RF-73):
 * a budget per row with its bar and a total that sums every row on screen. The
 * spend a bar and a badge read is the server's own derivation, never a sum this
 * table takes over a list of movements (RNF-07); the badge only names a
 * threshold crossed or a limit passed, and stays empty under either.
 */
export function BudgetsTable({
  rows,
  archived,
  empty,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}: {
  rows: BudgetTableRow[];
  // An archived budget is read-only: the way back is all its menu offers.
  archived: boolean;
  empty?: ReactNode;
  onEdit: (row: BudgetTableRow) => void;
  onArchive: (row: BudgetTableRow) => void;
  onRestore: (row: BudgetTableRow) => void;
  onDelete: (row: BudgetTableRow) => void;
}) {
  const moneyText = useMoneyText();
  const t = useTranslations("budgets");
  const tKey = useTranslations();
  const locale = useLocale();

  function figure(cents: number, currency: string): string {
    return moneyText(cents, currency, locale);
  }

  // The percentage a bar and its aria-label read, clamped so an overspend never
  // runs the track past its end.
  function pctOf(row: { spentCents: number; limitCents: number }): number {
    return Math.min(100, budgetPercent(row.spentCents, row.limitCents));
  }

  function toneOf(row: { overspent: boolean; overThreshold: boolean }) {
    if (row.overspent) return "red" as const;
    if (row.overThreshold) return "amber" as const;
    return undefined;
  }

  // `quedan` runs negative once a budget is overspent; it reads with the
  // ledger's own minus and in red rather than through Money's fixed tones,
  // which sign by kind and never by the figure they are handed. Past its
  // warning threshold it turns amber, so the state needs no column of its own.
  function remainingCell(cents: number, currency: string, warn = false) {
    const negative = cents < 0;
    return (
      <Text color={negative ? "red" : warn ? "amber" : undefined} weight={negative || warn ? "bold" : undefined}>
        {negative && MINUS}
        <Money
          minor={Math.abs(cents)}
          currency={currency}
          tone="plain"
          signed={false}
        />
      </Text>
    );
  }

  // Which currency a figure counts is said only when the list holds more than one (RF-124).
  const manyCurrencies = new Set(rows.map((row) => row.currency)).size > 1;

  const columns: DataColumn<BudgetTableRow>[] = [
    {
      key: "category",
      header: t("tableCategory"),
      width: WIDTHS.category,
      cell: (row) => (
        <Flex align="center" gap="2" minWidth="0">
          <CategoryTile color={row.color} size={9} />
          <Flex direction="column" minWidth="0">
            <Text size="2" weight="medium" truncate>
              {row.title}
            </Text>
            {(manyCurrencies || row.period !== "monthly") && (
              <Text size="1" color="gray" truncate>
                {[
                  row.period === "monthly" ? null : t(row.period === "weekly" ? "periodWeekly" : "periodYearly"),
                  manyCurrencies ? row.currency : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            )}
            <OwnerMark foreignOwner={row.foreignOwner} ownerName={row.ownerName} />
          </Flex>
        </Flex>
      ),
    },
    {
      key: "progress",
      header: t("tableProgress"),
      width: WIDTHS.progress,
      cell: (row) => (
        <Progress
          value={pctOf(row)}
          color={toneOf(row)}
          aria-label={t("tableProgressLabel", {
            name: row.title,
            amount: figure(row.spentCents, row.currency),
            limit: figure(row.limitCents, row.currency),
            pct: pctOf(row),
          })}
        />
      ),
    },
    {
      key: "spent",
      header: t("tableSpent"),
      width: WIDTHS.spent,
      align: "end",
      numeric: true,
      cell: (row) => (
        <Text weight="medium">
          <Money minor={row.spentCents} currency={row.currency} signed={false} />
        </Text>
      ),
    },
    {
      key: "limit",
      header: t("tableLimit"),
      width: WIDTHS.limit,
      align: "end",
      numeric: true,
      cell: (row) => (
        <Text color="gray">
          <Money minor={row.limitCents} currency={row.currency} signed={false} />
        </Text>
      ),
    },
    {
      key: "remaining",
      header: t("tableRemaining"),
      width: WIDTHS.remaining,
      align: "end",
      numeric: true,
      cell: (row) => remainingCell(row.remainingCents, row.currency, row.overThreshold),
    },
    {
      key: "menu",
      header: "",
      width: WIDTHS.menu,
      align: "end",
      cell: (row) => row.foreignOwner ? null : (
        <RowMenu
          rowName={row.title}
          items={
            archived
              ? [
                  {
                    key: "restore",
                    label: tKey("common.restore"),
                    onSelect: () => onRestore(row),
                  },
                  {
                    key: "delete",
                    label: tKey("common.delete"),
                    tone: "danger",
                    onSelect: () => onDelete(row),
                  },
                ]
              : [
                  {
                    key: "edit",
                    label: tKey("common.edit"),
                    onSelect: () => onEdit(row),
                  },
                  {
                    key: "archive",
                    label: tKey("common.archive"),
                    onSelect: () => onArchive(row),
                  },
                  {
                    key: "delete",
                    label: tKey("common.delete"),
                    tone: "danger",
                    onSelect: () => onDelete(row),
                  },
                ]
          }
        />
      ),
    },
  ];

  return (
    <DataTable
      label={t("title")}
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      empty={empty}
      columnGap="16px"
    />
  );
}
