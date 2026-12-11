"use client";

import { Plus, TriangleAlert } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import {
  cancelPlannedPaymentAction,
  deletePlannedPaymentAction,
} from "@/app/actions/planned-payments";
import {
  deleteRecurringRuleAction,
  pauseRecurringRuleAction,
  resumeRecurringRuleAction,
  skipRecurringRuleAction,
  undoSkipRecurringRuleAction,
} from "@/app/actions/recurring-rules";
import { OwnerMark } from "@/components/fund/owner-mark";
import { DebtPaymentDialog, paymentDebtOf, type PaymentDebt } from "@/components/planning/debt-payment-dialog";
import { UpcomingFormDialog } from "@/components/planning/upcoming-form-dialog";
import { UpcomingSettleDialog } from "@/components/planning/upcoming-settle-dialog";
import {
  Box,
  Button,
  Callout,
  Card,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Flex,
  FundChip,
  PlainLink,
  RowMenu,
  ScreenHeader,
  Separator,
  Text,
  type DataColumn,
} from "@/components/ui";
import type { UpcomingDebts } from "@/db/queries/home-lines";
import type { DebtsScreenData } from "@/db/queries/debts-screen";
import type { PlannedPaymentRow } from "@/db/queries/planned-payments";
import type { RecurringRuleRow } from "@/db/queries/recurring-rules";
import type { TransactionFormOptions } from "@/db/queries/transaction-form";
import { useRouter } from "@/i18n/navigation";
import type { CurrencyCode } from "@/lib/currency";
import { civilDateToDate, todayInBogota } from "@/lib/dates";
import { dateAfterSkip, previewOf, upcomingItems, type UpcomingItem } from "@/lib/fund/upcoming";
import { useDraftTarget } from "@/lib/kept-ui";
import { useActionErrorToast } from "@/lib/use-action-toast";
import { useMoneyText } from "@/lib/use-privacy";

type Removal = { payment: PlannedPaymentRow } | { rule: RecurringRuleRow };
// What the form dialog opens for: a new one, or the payment or rule it edits.
type UpcomingTarget = Removal | "new";

// One line of the list, whatever it is: the table and the phone's list both read it.
type Line = {
  key: string;
  date: string;
  title: string;
  kindWord: string;
  late: boolean;
  // What is wrong with the date, when it has passed and no other phrase of the row already says so.
  lateWord: string | null;
  // A card's or a loan's statement detail, a rule's pause.
  detail: string | null;
  account: string | undefined;
  ofFund: boolean;
  foreignOwner: boolean;
  ownerName: string | null;
  amount: string;
  income: boolean;
  action: { label: string; onPress: () => void } | null;
  menu: { key: string; label: string; onSelect: () => void; tone?: "danger" }[];
};

// The amount's right edge is one for every row: each row reserves the same action and menu tracks.
const WIDTHS = {
  date: "112px",
  name: "minmax(0, 1fr)",
  account: "230px",
  amount: "140px",
  action: "180px",
  menu: "60px",
} as const;

/**
 * «Lo que viene»: what the person scheduled (the payments that fall due, the incomes that are expected, the rules
 * that repeat) and each card's and loan's next payment (RF-308), as one list ordered by date. A desktop reads it as
 * a table of one line per row, a phone as a compact list; each row offers one action and the rest sit in its menu.
 * A kind with nothing in it shows nothing.
 */
export function UpcomingScreen({
  payments,
  rules,
  debts,
  payment,
  unreviewedCount,
  options,
  summary,
}: {
  payments: PlannedPaymentRow[];
  rules: RecurringRuleRow[];
  debts: UpcomingDebts;
  // The debts the cards and loans above are paid through, and the assets they are paid from: the same dialog Deudas opens.
  payment: Pick<DebtsScreenData, "withTerms" | "withoutTerms" | "payFrom">;
  unreviewedCount: number;
  options: TransactionFormOptions;
  // «Este mes pagas», drawn on the server: it moved here from Inicio.
  summary?: ReactNode;
}) {
  const t = useTranslations("upcoming");
  const tKey = useTranslations();
  const onActionError = useActionErrorToast();
  const moneyText = useMoneyText();
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();

  // "new" and a row share one dialog instance; its own key resets the form.
  const [formTarget, setFormTarget] = useDraftTarget<UpcomingTarget>("upcoming-form", null, {
    save: (target) => (target === "new" ? "new" : "payment" in target ? `payment:${target.payment.id}` : `rule:${target.rule.id}`),
    load: (saved) => {
      if (saved === "new") return "new";
      const payment = payments.find((row) => `payment:${row.id}` === saved);
      const rule = rules.find((row) => `rule:${row.id}` === saved);
      return payment ? { payment } : rule ? { rule } : null;
    },
  });
  const [settleTarget, setSettleTarget] = useState<PlannedPaymentRow | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PlannedPaymentRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Removal | null>(null);
  const [skipTarget, setSkipTarget] = useState<RecurringRuleRow | null>(null);
  const [payTarget, setPayTarget] = useState<{ debt: PaymentDebt; currency: CurrencyCode } | null>(null);

  const items = useMemo(
    () =>
      upcomingItems({
        payments,
        rules,
        debts: [
          ...debts.cards.map((debt) => ({ kind: "card" as const, date: debt.dueDate, debt })),
          ...debts.loans.map((debt) => ({ kind: "loan" as const, date: debt.dueDate, debt })),
        ],
      }),
    [payments, rules, debts],
  );
  const accountNames = new Map(options.accountDirectory.map((account) => [account.id, account.name]));
  // Only what moves a fund account wears the fund's mark.
  const fundAccountIds = new Set(options.accounts.filter((account) => account.groupId !== null).map((account) => account.id));
  const today = todayInBogota();

  // The payment dialog's own debt, read as the debts screen reads it; a loan asks what is left of its next cuota.
  function payDebt(item: Extract<UpcomingItem, { kind: "card" | "loan" }>) {
    const { accountId, currency } = item.debt;
    const withTerms = payment.withTerms.find((row) => row.accountId === accountId);
    const without = payment.withoutTerms.find((row) => row.accountId === accountId);
    const found = withTerms ? paymentDebtOf({ ...withTerms, terms: withTerms }) : without ? paymentDebtOf({ ...without, terms: null }) : null;
    if (found === null) return;
    const debt: PaymentDebt =
      item.kind === "loan"
        ? { ...found, loan: { hasSchedule: item.debt.number !== null, hasRate: found.loan?.hasRate ?? false, instalmentCents: item.debt.amountCents } }
        : found;
    setPayTarget({ debt, currency: currency as CurrencyCode });
  }

  const cancelState = useAction(cancelPlannedPaymentAction, {
    onSuccess() {
      toast.success(t(cancelTarget && cancelTarget.fromAccountId === null ? "cancel.income" : "cancel.paid"));
      setCancelTarget(null);
    },
    onError: onActionError,
  });
  const deletePayment = useAction(deletePlannedPaymentAction, {
    onSuccess() {
      toast.success(t("delete.done"));
      setDeleteTarget(null);
    },
    onError: onActionError,
  });
  const deleteRule = useAction(deleteRecurringRuleAction, {
    onSuccess() {
      toast.success(t("delete.done"));
      setDeleteTarget(null);
    },
    onError: onActionError,
  });
  const undoSkip = useAction(undoSkipRecurringRuleAction, { onError: onActionError });
  // The skip waits for its confirm; «Deshacer» in the notice gives the run back after it.
  const skip = useAction(skipRecurringRuleAction, {
    onSuccess({ data }) {
      const rule = skipTarget;
      setSkipTarget(null);
      if (!rule) return;
      toast.success(
        t("skipped", {
          date: format.dateTime(civilDateToDate(dateAfterSkip(rule)), { day: "numeric", month: "long" }),
        }),
        data
          ? {
              action: {
                label: tKey("transactions.undo"),
                onClick: () => undoSkip.execute({ id: rule.id, nextRunOn: data.previousRunOn }),
              },
            }
          : undefined,
      );
    },
    onError: onActionError,
  });
  const pause = useAction(pauseRecurringRuleAction, {
    onSuccess() {
      toast.success(tKey("recurringRules.pausedToast"));
    },
    onError: onActionError,
  });
  const resume = useAction(resumeRecurringRuleAction, {
    onSuccess() {
      toast.success(tKey("recurringRules.resumedToast"));
    },
    onError: onActionError,
  });

  function dayLabel(date: string): string {
    const day = civilDateToDate(date);
    // A date in another year says so, or it reads as the next one of its month.
    const otherYear = date.slice(0, 4) !== today.slice(0, 4);
    return format.dateTime(day, { day: "numeric", month: "short", ...(otherYear ? { year: "numeric" } : {}) });
  }

  // What the row is, in words, where the money moves and what it offers.
  function lineOf(item: UpcomingItem): Line {
    const { name, amountCents, currency, key } = previewOf(item);
    const late = item.date < today;
    const line: Line = {
      key: `${item.kind}:${key}`,
      date: item.date,
      late,
      title: name ?? tKey("plannedPayments.noConcept"),
      kindWord: "",
      lateWord: null,
      detail: null,
      account: undefined,
      ofFund: false,
      foreignOwner: false,
      ownerName: null,
      amount: moneyText(amountCents, currency, locale),
      income: false,
      action: null,
      menu: [],
    };
    let accountId: string | null = null;

    switch (item.kind) {
      case "payment":
      case "income": {
        const { payment: planned } = item;
        line.income = item.kind === "income";
        line.kindWord = t(line.income ? "kind.income" : "kind.payment");
        accountId = planned.fromAccountId ?? planned.toAccountId;
        ({ foreignOwner: line.foreignOwner, ownerName: line.ownerName } = planned);
        if (late) line.lateWord = t(line.income ? "late.income" : "late.payment");
        line.action = { label: t(line.income ? "act.arrived" : "act.pay"), onPress: () => setSettleTarget(planned) };
        line.menu.push(
          { key: "edit", label: tKey("common.edit"), onSelect: () => setFormTarget({ payment: planned }) },
          {
            key: "cancel",
            label: t(line.income ? "menu.cancelIncome" : "menu.cancelPayment"),
            onSelect: () => setCancelTarget(planned),
          },
          { key: "delete", label: t("menu.delete"), tone: "danger", onSelect: () => setDeleteTarget({ payment: planned }) },
        );
        break;
      }
      case "rule": {
        const { rule } = item;
        line.income = rule.toAccountId !== null;
        line.kindWord = t(`kind.repeat.${rule.frequency}`, { n: rule.intervalN });
        accountId = rule.fromAccountId ?? rule.toAccountId;
        ({ foreignOwner: line.foreignOwner, ownerName: line.ownerName } = rule);
        if (!rule.isActive) {
          line.detail = rule.pausedReason === "failed" ? tKey("recurringRules.pausedFailed") : t("paused");
        }
        line.action = rule.isActive
          ? { label: t(`act.skip.${rule.frequency}`), onPress: () => setSkipTarget(rule) }
          : { label: t("act.edit"), onPress: () => setFormTarget({ rule }) };
        if (rule.isActive) line.menu.push({ key: "edit", label: tKey("common.edit"), onSelect: () => setFormTarget({ rule }) });
        line.menu.push(
          rule.isActive
            ? { key: "pause", label: t("menu.pause"), onSelect: () => pause.execute({ id: rule.id }) }
            : { key: "resume", label: t("menu.resume"), onSelect: () => resume.execute({ id: rule.id }) },
          {
            key: "generated",
            label: tKey("recurringRules.rowViewGenerated"),
            onSelect: () => router.push(`/movements?rule=${rule.id}`),
          },
          { key: "delete", label: t("menu.delete"), tone: "danger", onSelect: () => setDeleteTarget({ rule }) },
        );
        break;
      }
      case "card": {
        const { debt } = item;
        line.kindWord = t("kind.card");
        if (late) line.lateWord = t("late.debt");
        line.detail = debt.totalCents === null
          ? t("cardNoStatement")
          : debt.minimumPaid
            ? t("cardMinimumPaid")
            : debt.minimumCents === null
              ? null
              : t("cardMinimum", { minimum: moneyText(debt.minimumCents, debt.currency, locale) });
        if (debt.totalCents === null) line.amount = "—";
        line.action = { label: t("act.pay"), onPress: () => payDebt(item) };
        break;
      }
      case "loan": {
        const { debt } = item;
        line.kindWord = t("kind.loan");
        // A cuota past its day says so in one sentence with its figure and day (RF-309).
        if (late && debt.number !== null) {
          line.detail = t("loanOverdue", {
            number: debt.number,
            amount: moneyText(debt.amountCents, debt.currency, locale),
            date: dayLabel(item.date),
          });
        } else {
          if (late) line.lateWord = t("late.debt");
          line.detail = debt.number === null || debt.count === null ? null : t("loanNumber", { number: debt.number, count: debt.count });
        }
        line.action = { label: t("act.pay"), onPress: () => payDebt(item) };
        break;
      }
    }

    line.account = accountId ? accountNames.get(accountId) : undefined;
    const movedId = item.kind === "card" || item.kind === "loan" ? item.debt.accountId : accountId;
    line.ofFund = movedId !== null && fundAccountIds.has(movedId);
    // Another member's personal plan can be read, never changed.
    if (line.foreignOwner) {
      line.action = null;
      line.menu = [];
    }
    return line;
  }

  const lines = items.map(lineOf);

  const addButton = (
    <Button type="button" onClick={() => setFormTarget("new")}>
      <Plus size={16} />
      {t("add")}
    </Button>
  );

  const columns: DataColumn<Line>[] = [
    {
      key: "date",
      header: t("columns.date"),
      width: WIDTHS.date,
      cell: (line) => (
        <Text size="2" weight="bold" color={line.late ? "red" : undefined}>
          {dayLabel(line.date)}
        </Text>
      ),
    },
    {
      key: "name",
      header: t("columns.name"),
      width: WIDTHS.name,
      cell: (line) => (
        <Flex direction="column" minWidth="0">
          <Flex align="center" gap="2" minWidth="0">
            <Text size="2" weight="medium" truncate>
              {line.title}
            </Text>
            <OwnerMark foreignOwner={line.foreignOwner} ownerName={line.ownerName} />
          </Flex>
          <Flex align="baseline" gap="2" minWidth="0">
            <Text size="1" color={line.late ? "red" : "gray"} wrap="nowrap">
              {[line.kindWord, line.lateWord].filter(Boolean).join(" · ")}
            </Text>
            {line.detail && (
              <Text size="1" color="gray" truncate>
                {line.detail}
              </Text>
            )}
          </Flex>
        </Flex>
      ),
    },
    {
      key: "account",
      header: t("columns.account"),
      width: WIDTHS.account,
      cell: (line) => (
        <Flex align="center" gap="2" minWidth="0">
          <Text size="2" truncate>
            {line.account}
          </Text>
          {line.ofFund && <FundChip label={tKey("fund.label")} />}
        </Flex>
      ),
    },
    {
      key: "amount",
      header: t("columns.amount"),
      width: WIDTHS.amount,
      align: "end",
      numeric: true,
      cell: (line) => (
        <Text size="2" weight="medium" color={line.income ? "jade" : undefined}>
          {line.amount}
        </Text>
      ),
    },
    {
      key: "action",
      header: "",
      width: WIDTHS.action,
      align: "end",
      cell: (line) =>
        line.action && (
          <Button
            type="button"
            size="2"
            variant="surface"
            color={line.late ? "amber" : "gray"}
            onClick={line.action.onPress}
          >
            {line.action.label}
          </Button>
        ),
    },
    {
      key: "menu",
      header: "",
      width: WIDTHS.menu,
      align: "end",
      cell: (line) => line.menu.length > 0 && <RowMenu rowName={line.title} items={line.menu} />,
    },
  ];

  // The phone has no room for a button per row: the row's own action leads its menu. Every row reserves the
  // menu's track, so the amounts end on one edge.
  function phoneRow(line: Line): ReactNode {
    const menu = line.action
      ? [{ key: "action", label: line.action.label, onSelect: line.action.onPress }, ...line.menu]
      : line.menu;
    return (
      <Flex align="center" gap="1">
        <Flex flexGrow="1" minWidth="0" direction="column" gap="1">
          <Flex justify="between" align="baseline" gap="3">
            <Text size="3" weight="medium">
              {line.title}
            </Text>
            <Text size="3" weight="medium" wrap="nowrap" color={line.income ? "jade" : undefined}>
              {line.amount}
            </Text>
          </Flex>
          <Text size="2" color={line.late ? "red" : "gray"}>
            {[dayLabel(line.date), line.kindWord, line.lateWord, line.account, line.detail].filter(Boolean).join(" · ")}
          </Text>
          <OwnerMark foreignOwner={line.foreignOwner} ownerName={line.ownerName} />
        </Flex>
        {menu.length > 0 ? <RowMenu rowName={line.title} items={menu} /> : <Box width="44px" flexShrink="0" />}
      </Flex>
    );
  }

  return (
    <Flex direction="column" gap="4">
      <ScreenHeader title={t("title")} actions={addButton} />

      {summary}

      {/* Generated movements land marked automatic until confirmed (RF-31); the banner leads to the ledger to
          review them and stays hidden at zero. */}
      {unreviewedCount > 0 && (
        <PlainLink href="/movements?unreviewed=1">
          <Callout.Root color="amber" variant="soft">
            <Callout.Icon>
              <TriangleAlert size={16} aria-hidden />
            </Callout.Icon>
            <Callout.Text>{tKey("recurringRules.unreviewedBanner", { count: unreviewedCount })}</Callout.Text>
          </Callout.Root>
        </PlainLink>
      )}

      {lines.length === 0 ? (
        <EmptyState title={t("emptyTitle")} description={t("emptyDescription")} action={addButton} />
      ) : (
        <>
          <Box display={{ initial: "none", lg: "block" }}>
            <DataTable label={t("title")} columns={columns} rows={lines} rowKey={(line) => line.key} columnGap="16px" />
          </Box>
          <Box display={{ initial: "block", lg: "none" }}>
            <Card>
              <Flex direction="column" gap="2">
                {lines.map((line, index) => (
                  <Flex key={line.key} direction="column" gap="2">
                    {index > 0 && <Separator size="4" />}
                    {phoneRow(line)}
                  </Flex>
                ))}
              </Flex>
            </Card>
          </Box>
        </>
      )}

      <UpcomingFormDialog
        keepAs="upcoming-form"
        open={formTarget !== null}
        onOpenChange={(open) => {
          if (!open) setFormTarget(null);
        }}
        options={options}
        payment={formTarget && formTarget !== "new" && "payment" in formTarget ? formTarget.payment : undefined}
        rule={formTarget && formTarget !== "new" && "rule" in formTarget ? formTarget.rule : undefined}
      />

      <UpcomingSettleDialog
        open={settleTarget !== null}
        onOpenChange={(open) => {
          if (!open) setSettleTarget(null);
        }}
        payment={settleTarget ?? undefined}
        options={options}
      />

      {payTarget && (
        <DebtPaymentDialog
          open
          onOpenChange={(open) => {
            if (!open) setPayTarget(null);
          }}
          debt={payTarget.debt}
          currency={payTarget.currency}
          payFrom={payment.payFrom}
        />
      )}

      {skipTarget && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setSkipTarget(null)}
          title={t(`act.skip.${skipTarget.frequency}`)}
          description={t("skipConfirm", {
            name: skipTarget.description ?? tKey("plannedPayments.noConcept"),
            from: dayLabel(skipTarget.nextRunOn),
            to: dayLabel(dateAfterSkip(skipTarget)),
          })}
          confirmLabel={t(`act.skip.${skipTarget.frequency}`)}
          cancelLabel={tKey("common.cancel")}
          tone="neutral"
          pending={skip.isPending}
          onConfirm={() => skip.execute({ id: skipTarget.id })}
        />
      )}

      {cancelTarget && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setCancelTarget(null)}
          title={t(cancelTarget.fromAccountId === null ? "cancel.incomeTitle" : "cancel.payTitle")}
          description={t("cancel.description")}
          confirmLabel={t(cancelTarget.fromAccountId === null ? "cancel.incomeTitle" : "cancel.payTitle")}
          cancelLabel={tKey("common.cancel")}
          tone="neutral"
          pending={cancelState.isPending}
          onConfirm={() => cancelState.execute({ plannedPaymentId: cancelTarget.id })}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title={t("delete.title")}
          description={t("delete.description")}
          confirmLabel={tKey("common.delete")}
          cancelLabel={tKey("common.cancel")}
          pending={deletePayment.isPending || deleteRule.isPending}
          onConfirm={() =>
            "payment" in deleteTarget
              ? deletePayment.execute({ plannedPaymentId: deleteTarget.payment.id })
              : deleteRule.execute({ id: deleteTarget.rule.id })
          }
        />
      )}
    </Flex>
  );
}
