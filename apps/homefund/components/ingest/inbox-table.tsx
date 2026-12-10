"use client";

import { useState, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";

import {
  Badge,
  CategoryTile,
  Checkbox,
  DeliveryAmount,
  DeliveryAsk,
  DeliveryChip,
  DeliveryGroup,
  DeliveryRow,
  Money,
  RowMenu,
  Text,
} from "@/components/ui";
import type { CurrencyCode } from "@/lib/currency";
import { civilDateToDate } from "@/lib/dates";

// One delivery, already named: the screen holds the account and category maps
// and resolves the currency a missing account falls back to (RF-121), so a
// row costs no lookup of its own.
export type InboxTableRow = {
  id: string;
  createdAt: Date;
  // The day the message prints; null when it prints none (the arrival day stands in).
  occurredOn: string | null;
  // A ready row carries a checkbox, and the screen records the chosen ones together.
  selectable: boolean;
  selected: boolean;
  merchantLabel: string | null;
  // Where it came from, in words, or null once the key is gone (RF-203).
  via: string | null;
  rawText: string;
  // «Cerca de <sitio>» (RF-320), or null when the shortcut sent no location.
  near: string | null;
  category: { name: string; color: string | null } | null;
  account: string | null;
  // A card purchase whose ending matches no card: the person says which card it was.
  askCard: boolean;
  // A transfer that names where the money left from and not where it landed.
  toMissing: boolean;
  // Null only when the message named no figure at all; an account-less amount
  // still carries the scope's currency rather than falling back to pesos.
  amountMinor: number | null;
  currency: CurrencyCode;
  // What the proposal would record: money out unless the message says money in.
  direction: "income" | "expense" | "transfer";
  // A transfer into the person's own cash: «Retirar efectivo».
  withdrawal: boolean;
  isComplete: boolean;
  // A movement recorded by hand already stands for it, so discarding is what the row proposes (RF-246).
  recorded: boolean;
  // The message names a number nobody saved yet (RF-189).
  canSaveNumber: boolean;
  // The proposal's own day, set only when it is before the account opened.
  beforeOpeningOn: string | null;
};

type Handlers = {
  onSelectedChange: (id: string, selected: boolean) => void;
  onSaveNumber: (id: string) => void;
  onAccept: (id: string) => void;
  onReview: (id: string) => void;
  onReject: (id: string) => void;
};

type GroupKey = "ready" | "missing" | "recorded";

function groupOf(row: InboxTableRow): GroupKey {
  if (row.recorded) return "recorded";
  return row.isComplete ? "ready" : "missing";
}

/**
 * The review queue as grouped card rows (RF-90, RF-91, RF-99): ready to record,
 * missing something, and already recorded. Nothing here decides anything — the
 * caller owns the accept/review/reject verbs, so a missing field's button and a
 * row's menu route into the prefilled form without this component knowing the
 * movement form exists.
 */
export function InboxTable({
  rows,
  readyActions,
  ...handlers
}: Handlers & {
  rows: InboxTableRow[];
  // The selection bar, at the head of «Listos para anotar».
  readyActions?: ReactNode;
}) {
  const t = useTranslations("ingest");
  const groups: GroupKey[] = ["ready", "missing", "recorded"];

  return (
    <>
      {groups.map((key) => {
        const members = rows.filter((row) => groupOf(row) === key);
        if (members.length === 0) return null;
        return (
          <DeliveryGroup
            key={key}
            titleId={`inbox-group-${key}`}
            title={t(`group.${key}`)}
            actions={key === "ready" && readyActions}
          >
            {members.map((row) => (
              <InboxRow key={row.id} row={row} {...handlers} />
            ))}
          </DeliveryGroup>
        );
      })}
    </>
  );
}

function InboxRow({ row, onSelectedChange, onSaveNumber, onAccept, onReview, onReject }: Handlers & { row: InboxTableRow }) {
  const t = useTranslations("ingest");
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const name = row.merchantLabel ?? t("noMerchant");
  const day = format.dateTime(row.occurredOn === null ? row.createdAt : civilDateToDate(row.occurredOn), {
    day: "numeric",
    month: "short",
  });
  const kind = t(
    row.direction === "income"
      ? "kindIncome"
      : row.direction === "transfer"
        ? row.withdrawal
          ? "kindWithdrawal"
          : "kindTransfer"
        : "kindExpense",
  );
  const ask = (label: string) => <DeliveryAsk label={label} onClick={() => onReview(row.id)} />;
  const via = [row.via, row.near].filter((part) => part !== null).join(" · ");

  return (
    <DeliveryRow
      check={
        row.selectable && (
          <Checkbox
            size="3"
            checked={row.selected}
            onCheckedChange={(checked) => onSelectedChange(row.id, checked === true)}
            aria-label={t("chooseDelivery", { name })}
          />
        )
      }
      name={name}
      chips={
        <>
          {row.direction !== "transfer" &&
            (row.category ? (
              <DeliveryChip>
                <CategoryTile color={row.category.color} size={8} />
                {row.category.name}
              </DeliveryChip>
            ) : (
              ask(t("categoryMissing"))
            ))}
          {row.account ? <DeliveryChip>{row.account}</DeliveryChip> : ask(t(row.askCard ? "cardMissing" : "accountMissing"))}
          {row.account && row.toMissing && ask(t("toAccountMissing"))}
        </>
      }
      text={row.rawText}
      via={via}
      open={open}
      onToggle={() => setOpen(!open)}
      toggleLabel={open ? t("hideRawText") : t("showRawText")}
      figure={
        <>
          {row.amountMinor === null ? (
            ask(t("amountMissing"))
          ) : (
            <DeliveryAmount>
              <Money
                minor={row.amountMinor}
                currency={row.currency}
                tone={row.direction === "income" ? "income" : row.direction === "transfer" ? "transfer" : "plain"}
              />
            </DeliveryAmount>
          )}
          <Text size="2" color="gray">
            {kind} · {day}
          </Text>
          {row.beforeOpeningOn !== null && (
            <Text size="1" color="amber" align="right">
              {t("beforeOpening", {
                date: format.dateTime(civilDateToDate(row.beforeOpeningOn), { day: "numeric", month: "short" }),
              })}
            </Text>
          )}
        </>
      }
      state={
        row.recorded ? (
          <Badge color="blue">{t("alreadyRecorded")}</Badge>
        ) : (
          <Badge color={row.isComplete ? "green" : "amber"}>
            {row.isComplete ? t("stateComplete") : t("stateIncomplete")}
          </Badge>
        )
      }
      menu={
        <RowMenu
          rowName={name}
          items={[
            ...(row.recorded
              ? [{ key: "rejectRecorded", label: t("rejectDuplicate"), tone: "danger" as const, onSelect: () => onReject(row.id) }]
              : []),
            {
              key: "accept",
              label: t("accept"),
              // A complete proposal records in one action; an incomplete one
              // opens the same prefilled form "openForm" does, never writing
              // on its own (RF-91).
              onSelect: () => (row.isComplete ? onAccept(row.id) : onReview(row.id)),
            },
            { key: "openForm", label: t("openForm"), onSelect: () => onReview(row.id) },
            ...(row.canSaveNumber
              ? [{ key: "saveNumber", label: t("saveNumber"), onSelect: () => onSaveNumber(row.id) }]
              : []),
            ...(row.recorded
              ? []
              : [{ key: "reject", label: t("reject"), tone: "danger" as const, onSelect: () => onReject(row.id) }]),
          ]}
        />
      }
    />
  );
}
