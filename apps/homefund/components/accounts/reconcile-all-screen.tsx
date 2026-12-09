"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";

import { reconcileAccountsAction } from "@/app/actions/account-reconciliations";
import {
  AmountField,
  Button,
  Card,
  EmptyState,
  Field,
  FieldControl,
  FieldError,
  FieldLabel,
  Flex,
  Money,
  ScreenHeader,
  Spinner,
  Text,
  TextField,
  TextLink,
} from "@/components/ui";
import { useRouter } from "@/i18n/navigation";
import { nameCarriesHolder } from "@/lib/account-detail";
import { owedFromCupo } from "@/lib/cupo";
import { civilDateToDate, todayInBogota } from "@/lib/dates";
import type { CurrencyCode } from "@/lib/currency";
import type { Locale } from "@/lib/locales";
import { amountToInput, parseAmount } from "@/lib/money";
import { useMoneyText } from "@/lib/use-privacy";
import { useActionErrorToast, type MessageKey } from "@/lib/use-action-toast";
import { checkRealAmount, flipsSign } from "@/lib/validation/account-reconciliation";

export type ReconcileAllRow = {
  id: string;
  name: string;
  kind: "asset" | "liability";
  subtype: string;
  currency: CurrencyCode;
  // The figure HomeFund derives for today, the ledger's own sign: a debt is negative.
  derivedCents: number;
  // What the account's pockets hold, inside `derivedCents`: the bank counts them with the account.
  pocketsCents: number;
  institution: string | null;
  lastFour: string | null;
  holderName: string | null;
  // Days since the last count, or since the account was added when it was never counted.
  ageDays: number;
  never: boolean;
  // The limit the terms store, which the cupo helper opens with; null when there is none.
  creditLimitCents: number | null;
  // Purchases in another currency not billed yet, which the bank already counts against the limit: the
  // helper takes them off so they are not counted twice.
  toBillCents: number;
};

// A refusal sits under the row it names; the other rows keep what was typed.
type Refusal = { accountId: string; text: string };

type Cupo = { open: boolean; total: string; available: string };

const NO_CUPO: Cupo = { open: false, total: "", available: "" };

// Under one peso (100 cents) apart reads as the same figure: an adjustment of «+$0» helps no one.
const CLOSE_ENOUGH_CENTS = 100;

// The derived figure in the field's frame: a debt in what is owed.
function derivedFigure(row: ReconcileAllRow, locale: Locale): string {
  const framed = row.kind === "liability" ? -row.derivedCents : row.derivedCents;
  return `${framed < 0 ? "-" : ""}${amountToInput(Math.abs(framed), row.currency, locale)}`;
}

function isCloseEnough(row: ReconcileAllRow, typed: string): boolean {
  const check = checkRealAmount(typed, row.currency);
  if (!check.ok) return false;
  const counted = row.kind === "liability" && check.cents !== 0 ? -check.cents : check.cents;
  return Math.abs(counted - row.derivedCents) < CLOSE_ENOUGH_CENTS;
}

export function ReconcileAllScreen({ rows }: { rows: ReconcileAllRow[] }) {
  const t = useTranslations("accounts");
  const tKey = useTranslations();
  const router = useRouter();
  const locale = useLocale() as Locale;
  const format = useFormatter();
  const moneyText = useMoneyText();
  const onActionError = useActionErrorToast();

  const [typed, setTyped] = useState<Record<string, string>>({});
  // A card with a stored limit has it already written when the helper opens.
  const [cupos, setCupos] = useState<Record<string, Cupo>>(() =>
    Object.fromEntries(
      rows
        .filter((row) => row.kind === "liability" && row.creditLimitCents !== null)
        .map((row) => [
          row.id,
          { open: false, total: amountToInput(row.creditLimitCents!, row.currency, locale), available: "" },
        ]),
    ),
  );
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  const reconcile = useAction(reconcileAccountsAction, {
    onSuccess({ data }) {
      if (data?.ok) {
        toast.success(t("reconcileAllDone", { count: data.rows.length }));
        router.push("/settings/accounts");
        return;
      }

      const named = data?.date
        ? format.dateTime(civilDateToDate(data.date), { day: "numeric", month: "short" })
        : "";
      const messageKey = data?.messageKey ?? "errors.reconcileFailed";
      setRefusal({
        accountId: data?.accountId ?? "",
        text:
          messageKey === "errors.reconcileStale"
            ? t("reconcileAllStale")
            : tKey(messageKey as MessageKey, { date: named }),
      });
      // The derived figures are read again, so the gaps on screen are the ones a retry would book.
      if (messageKey === "errors.reconcileStale") router.refresh();
    },
    onError: onActionError,
  });

  if (rows.length === 0) {
    return (
      <Flex direction="column" gap="4">
        <ScreenHeader title={t("reconcileAllTitle")} />
        <EmptyState
          align="start"
          variant="filtered"
          title={t("reconcileAllEmptyTitle")}
          description={t("reconcileAllEmptyDescription")}
          action={<TextLink href="/settings/accounts">{t("reconcileAllBack")}</TextLink>}
        />
      </Flex>
    );
  }

  const checks = new Map(
    rows.map((row) => [
      row.id,
      (typed[row.id] ?? "").trim() === "" ? null : checkRealAmount(typed[row.id], row.currency),
    ]),
  );
  const ready = rows.filter((row) => checks.get(row.id)?.ok);
  const invalid = rows.some((row) => checks.get(row.id)?.ok === false);
  const pending = reconcile.isPending;
  // Said once above the list instead of on every card.
  const allNever = rows.every((row) => row.never);

  function setFigure(id: string, value: string) {
    setRefusal(null);
    setTyped((current) => ({ ...current, [id]: value }));
  }

  // The helper writes the debt of today into the field the person can still correct: total limit minus available.
  function setCupo(row: ReconcileAllRow, patch: Partial<Cupo>) {
    const next = { ...(cupos[row.id] ?? NO_CUPO), ...patch };
    setCupos((current) => ({ ...current, [row.id]: next }));
    const [total, available] = [parseAmount(next.total), parseAmount(next.available)];
    if (total === null || available === null) return;

    // The bank's available credit already counts what is waiting to be billed in another currency, which this
    // pocket does not hold: it comes off, or the purchase is owed twice.
    const owed = owedFromCupo({ limitCents: total, availableCents: available, toBillCents: row.toBillCents });
    setFigure(row.id, `${owed < 0 ? "-" : ""}${amountToInput(Math.abs(owed), row.currency, locale)}`);
  }

  function submit() {
    setRefusal(null);
    reconcile.execute({
      reconciledOn: todayInBogota(),
      items: ready.map((row) => ({
        accountId: row.id,
        // A count under one peso off books no adjustment: the figure sent is the derived one itself.
        realAmount: isCloseEnough(row, typed[row.id]) ? derivedFigure(row, locale) : typed[row.id],
        expectedDerivedCents: row.derivedCents,
      })),
    });
  }

  return (
    <Flex direction="column" gap="4">
      <ScreenHeader
        title={t("reconcileAllTitle")}
        actions={
          <Button type="button" size="3" tap disabled={pending || invalid || ready.length === 0} onClick={submit}>
            {pending && <Spinner />}
            {pending ? t("reconcilePending") : t("reconcileAllSubmit", { count: ready.length })}
          </Button>
        }
      />

      <Text size="2" color="gray">
        {t(allNever ? "reconcileAllIntroNever" : "reconcileAllIntro")}
        {rows.some((row) => row.kind === "liability") && ` ${t("reconcileAllLiabilityNote")}`}
      </Text>

      <Flex direction="column" gap="3">
        {rows.map((row) => {
          const liability = row.kind === "liability";
          // A loan has no limit, statement or cut-off: only a card talks of cupo.
          const loan = row.subtype === "loan";
          const check = checks.get(row.id) ?? null;
          const cupo = cupos[row.id] ?? NO_CUPO;
          const parts = [
            row.institution,
            row.lastFour ? t("lastFourDetail", { digits: row.lastFour }) : null,
            row.holderName && !nameCarriesHolder(row.name, row.holderName)
              ? t("holderOf", { name: row.holderName })
              : null,
          ].filter((part): part is string => Boolean(part));

          // The gap in the field's frame: what was typed minus «Según HomeFund», a debt in what is owed.
          const counted = check?.ok ? (liability && check.cents !== 0 ? -check.cents : check.cents) : null;
          const rawGap = counted === null ? null : counted - row.derivedCents;
          const gap = rawGap !== null && Math.abs(rawGap) < CLOSE_ENOUGH_CENTS ? 0 : rawGap;
          const fieldGap = gap === null ? null : liability ? -gap : gap;
          const slip = counted !== null && flipsSign(counted, row.derivedCents);
          const refused = refusal?.accountId === row.id ? refusal.text : undefined;

          return (
            <Card key={row.id} size="2">
              <Flex direction="column" gap="3">
                <Flex direction={{ initial: "column", sm: "row" }} justify="between" align="start" gap="3">
                  <Flex direction="column" gap="1" minWidth="0">
                    <Text size="3" weight="bold">
                      {row.name}
                    </Text>
                    {parts.length > 0 && (
                      <Text size="2" color="gray">
                        {parts.join(" · ")}
                      </Text>
                    )}
                    {!allNever && (
                      <Text size="2" color="gray">
                        {row.never
                          ? t("reconcileAgeNever")
                          : row.ageDays === 0
                            ? t("reconcileAgeToday")
                            : t("reconcileAgeDays", { days: row.ageDays })}
                      </Text>
                    )}
                  </Flex>
                  <Flex direction="column" align={{ initial: "start", sm: "end" }} gap="1">
                    <Text size="2" color="gray">
                      {t("reconcileDerived")}
                    </Text>
                    {/* The ledger's own sign, as Cuentas draws it: a debt is negative. */}
                    <Money
                      minor={row.derivedCents}
                      currency={row.currency}
                      tone="plain"
                      signed
                    />
                    {row.pocketsCents !== 0 && (
                      <Text size="1" color="gray">
                        {t.rich("reconcileIncludesPockets", {
                          amount: () => <Money minor={row.pocketsCents} currency={row.currency} tone="plain" signed size="inherit" />,
                        })}
                      </Text>
                    )}
                  </Flex>
                </Flex>

                <Field invalid={check?.ok === false || refused !== undefined}>
                  <FieldLabel htmlFor={`reconcile-all-${row.id}`}>
                    {t(loan ? "reconcileAllRealLoan" : liability ? "reconcileAllRealLiability" : "reconcileAllRealAsset")}
                  </FieldLabel>
                  <FieldControl tap>
                    {/* A plain field, not the amount field: a debt paid too much is typed with a minus, which the
                        amount field would drop. */}
                    <TextField.Root
                      id={`reconcile-all-${row.id}`}
                      size="3"
                      inputMode="text"
                      value={typed[row.id] ?? ""}
                      readOnly={pending}
                      onChange={(event) => setFigure(row.id, event.target.value)}
                    />
                  </FieldControl>
                  <FieldError
                    errors={
                      check?.ok === false ? [{ message: tKey(check.messageKey as MessageKey) }] : undefined
                    }
                  >
                    {refused}
                  </FieldError>
                </Field>

                {liability && !loan && (
                  <Flex direction="column" gap="2" align="start">
                    <Button
                      type="button"
                      variant="ghost"
                      size="2"
                      tap
                      aria-expanded={cupo.open}
                      onClick={() => setCupos((current) => ({ ...current, [row.id]: { ...cupo, open: !cupo.open } }))}
                    >
                      {t("reconcileAllCupoToggle")}
                      {cupo.open ? <ChevronUp size={15} aria-hidden /> : <ChevronDown size={15} aria-hidden />}
                    </Button>
                    {cupo.open && (
                      <Flex gap="3" wrap="wrap" width="100%">
                        <Field>
                          <FieldLabel htmlFor={`reconcile-all-total-${row.id}`}>
                            {t("reconcileAllCupoTotal")}
                          </FieldLabel>
                          <FieldControl tap>
                            <AmountField
                              id={`reconcile-all-total-${row.id}`}
                              size="3"
                              inputMode="text"
                              value={cupo.total}
                              readOnly={pending}
                              onChange={(event) => setCupo(row, { total: event.target.value })}
                            />
                          </FieldControl>
                        </Field>
                        <Field>
                          <FieldLabel htmlFor={`reconcile-all-available-${row.id}`}>
                            {t("reconcileAllCupoAvailable")}
                          </FieldLabel>
                          <FieldControl tap>
                            <AmountField
                              id={`reconcile-all-available-${row.id}`}
                              size="3"
                              inputMode="text"
                              value={cupo.available}
                              readOnly={pending}
                              onChange={(event) => setCupo(row, { available: event.target.value })}
                            />
                          </FieldControl>
                        </Field>
                      </Flex>
                    )}
                    {cupo.open && (
                      <Text size="2" color="gray">
                        {row.toBillCents !== 0
                          ? t("reconcileAllCupoNoteForeign", {
                              amount: moneyText(row.toBillCents, row.currency, locale),
                            })
                          : t("reconcileAllCupoNote")}
                      </Text>
                    )}
                  </Flex>
                )}

                {fieldGap !== null && gap !== null && (
                  <Flex direction="column" gap="1">
                    <Flex justify="between" align="center" gap="3">
                      <Text size="2">{t("reconcileGap")}</Text>
                      <Money
                        minor={fieldGap}
                        currency={row.currency}
                        signed="always"
                        tone={gap > 0 ? "income" : gap < 0 ? "expense" : "plain"}
                      />
                    </Flex>
                    {gap === 0 && (
                      <Text size="2" color="gray">
                        {t("reconcileBalanced")}
                      </Text>
                    )}
                    {slip && (
                      <Text size="2" color="gray">
                        {t("reconcileAllSlip")}
                      </Text>
                    )}
                  </Flex>
                )}
              </Flex>
            </Card>
          );
        })}
      </Flex>

    </Flex>
  );
}
