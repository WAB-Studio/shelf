"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { createCardAction, saveCardLimitAction } from "@/app/actions/cards";
import { createAccountAction } from "@/app/actions/accounts";
import { saveDebtTermsAction } from "@/app/actions/debt-terms";
import {
  AmountField,
  Button,
  Callout,
  DateInput,
  Dialog,
  Field,
  FieldControl,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldMessage,
  Flex,
  Grid,
  SegmentedControl,
  Select,
  Spinner,
  Text,
  TextField,
} from "@/components/ui";
import type { DebtOverviewRow } from "@/db/queries/debt-overview";
import type { DebtSubtype } from "@/db/queries/debts-screen";
import {
  BASE_CURRENCY,
  minorUnitExponent,
  OFFERED_CURRENCIES,
  type CurrencyCode,
  type OfferedCurrency,
} from "@/lib/currency";
import { todayInBogota } from "@/lib/dates";
import type { Locale } from "@/lib/locales";
import { amountToInput, parseAmount } from "@/lib/money";
import { useActionErrorToast } from "@/lib/use-action-toast";
import {
  ACCOUNT_PLACEMENTS,
  createAccountSchema,
  openAccountSchema,
  type CreateAccountInput,
} from "@/lib/validation/account";
import {
  cardTermsSchema,
  debtTermsSchema,
  fractionToPercent,
  requireRateOnLoan,
  type DebtTermsInput,
} from "@/lib/validation/debt-terms";

// A currency with decimals needs the keypad that types one (RF-121).
function amountInputMode(currency: CurrencyCode): "decimal" | "numeric" {
  return minorUnitExponent(currency) > 0 ? "decimal" : "numeric";
}

// The liability the "complete" mode writes terms onto: the screen resolves its
// derived balance and passes it in, so the dialog never reads a stored one. A
// debt that already carries terms arrives with them (`stored`), and the form
// opens on them.
export type DebtAccount = {
  accountId: string;
  name: string;
  owedCents: number;
};

// The debt a form writes terms onto: which class it is decides the fields.
export type DebtTermsTarget = DebtAccount & {
  subtype: DebtSubtype;
  stored?: DebtOverviewRow["stored"];
};

// Create mode owns both an account and its terms, but the account does not exist
// yet: it drops `accountId` from the terms half and lets step one supply it.
// The minimum XOR is enforced by the toggle below, so the server keeps the
// `minimumBothSet` refinement and this half does not repeat it.
const debtTermsShape = Object.fromEntries(
  Object.entries(debtTermsSchema.shape).filter(([key]) => key !== "accountId"),
) as Omit<typeof debtTermsSchema.shape, "accountId">;
const createDebtSchema = z.object({
  ...createAccountSchema.shape,
  ...debtTermsShape,
});

// A loan is asked its cuota before anything else about its terms: without it
// the screen cannot say how many are left.
function requireLoanInstallment(
  data: { subtype: string; minimumPayment?: string | null },
  ctx: z.RefinementCtx,
) {
  if (data.subtype === "loan" && !data.minimumPayment?.trim()) {
    ctx.addIssue({ code: "custom", message: "debts.errors.installmentRequired", path: ["minimumPayment"] });
  }
}
// A card is opened with its cupo and may go without a rate; a loan needs its cuota and its rate (RF-322, RF-321).
// The card's account half is the server's own schema, so a cupo it refuses is marked on its field.
const createCardFormSchema = openAccountSchema.and(z.object(debtTermsShape));
const createLoanSchema = createDebtSchema.superRefine(requireLoanInstallment).superRefine(requireRateOnLoan);
const termsLoanSchema = debtTermsSchema.superRefine(
  // The terms half carries no subtype: only the loan form reaches it asking for a cuota.
  (data, ctx) => requireLoanInstallment({ subtype: data.debtKind === "installment" ? "loan" : "card", minimumPayment: data.minimumPayment }, ctx),
);

// A superset of both modes' shapes plus the UI-only minimum toggle: the resolver
// strips whichever key the active schema does not declare, so `accountId` never
// reaches the create step and the account fields never reach the terms step.
type DebtFormValues = {
  accountId: string;
  name: string;
  kind: "liability";
  subtype: DebtSubtype;
  settlementCurrency: OfferedCurrency;
  placement: (typeof ACCOUNT_PLACEMENTS)[number];
  institution: string;
  lastFour: string;
  amount: string;
  balanceOn: string;
  debtKind: "revolving" | "installment";
  annualRate: string;
  // Which minimum the user is entering; drives which input shows and keeps the
  // other value null so a fixed amount and a percentage never coexist.
  minimumMode: "fixed" | "pct";
  minimumPayment: string | null;
  minimumPaymentPct: string | null;
  creditLimit: string | null;
  statementCutOffDay: number | null;
  paymentDueDay: number | null;
  termMonths: number | null;
  aval: string | null;
};

/**
 * One form for each class of debt (RF-286): a card asks its limit, cut-off day, payment day and minimum; a loan its
 * cuota, payment day, term and rate. It creates the debt with its terms, completes a debt that has none, or edits the
 * terms a debt carries; the class decides which fields stand and nothing else about the form changes.
 */
export function DebtFormDialog({
  open,
  onOpenChange,
  mode,
  subtype,
  hasGroup,
  account,
  currency = BASE_CURRENCY,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "complete";
  // The class of a new debt; a debt that exists carries its own.
  subtype: DebtSubtype;
  hasGroup: boolean;
  account?: DebtTermsTarget;
  // The currency the account settles in: the terms are typed in its minor unit
  // (RF-121). A new debt picks its own in the form.
  currency?: OfferedCurrency;
}) {
  const t = useTranslations("debts");
  // Set once the account exists but its terms did not land: the dialog then
  // edits that account, so a retry never creates a second one.
  const [createdId, setCreatedId] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (!next) setCreatedId(null);
    onOpenChange(next);
  }

  const creating = mode === "create" && !createdId;
  const title = creating
    ? subtype === "loan"
      ? t("addLoanTitle")
      : t("addCardTitle")
    : subtype === "loan"
      ? t("termsLoanTitle")
      : t("termsCardTitle");

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Content>
        <Dialog.Title>{title}</Dialog.Title>
        {/* Closing unmounts the content, and the key remounts on a change of
            subject, so the form below is always born with fresh defaults. */}
        <DebtForm
          key={`${account?.accountId ?? "create"}:${subtype}`}
          mode={mode}
          subtype={subtype}
          hasGroup={hasGroup}
          account={account}
          currency={currency}
          createdId={createdId}
          onCreated={setCreatedId}
          onOpenChange={handleOpenChange}
        />
      </Dialog.Content>
    </Dialog.Root>
  );
}

function DebtForm({
  mode,
  subtype,
  hasGroup,
  account,
  currency: accountCurrency,
  createdId,
  onCreated,
  onOpenChange,
}: {
  mode: "create" | "complete";
  subtype: DebtSubtype;
  hasGroup: boolean;
  account?: DebtTermsTarget;
  currency: OfferedCurrency;
  createdId: string | null;
  onCreated: (accountId: string) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("debts");
  // Root-scoped: the keys under `common` sit outside the `debts` namespace.
  const tKey = useTranslations();
  const locale = useLocale() as Locale;

  const isLoan = subtype === "loan";
  // Create until the account exists; after that only its terms are saved.
  const isCreate = mode === "create" && !createdId;
  const stored = account?.stored;
  const form = useForm<DebtFormValues>({
    // useForm reads the option on every render, so the resolver follows the mode.
    resolver: (isCreate
      ? zodResolver(isLoan ? createLoanSchema : createCardFormSchema)
      : zodResolver(isLoan ? termsLoanSchema : cardTermsSchema)) as unknown as Resolver<DebtFormValues>,
    defaultValues: {
      accountId: account?.accountId ?? "",
      name: "",
      kind: "liability",
      subtype,
      settlementCurrency: accountCurrency,
      placement: "personal",
      institution: "",
      lastFour: "",
      amount: "",
      // «¿Desde cuándo la tienes?»: today unless the person says it began earlier.
      balanceOn: todayInBogota(),
      debtKind: isLoan ? "installment" : "revolving",
      // A cupo-only card stores a placeholder rate: it opens empty so saving never writes a made-up 0 %.
      annualRate: stored && !stored.rateMissing ? fractionToPercent(stored.annualRate) : "",
      minimumMode: stored?.minimumPaymentPct != null ? "pct" : "fixed",
      minimumPayment:
        stored?.fixedMinimumCents != null ? amountToInput(stored.fixedMinimumCents, accountCurrency, locale) : null,
      minimumPaymentPct: stored?.minimumPaymentPct != null ? fractionToPercent(stored.minimumPaymentPct) : null,
      creditLimit: stored?.creditLimitCents != null ? amountToInput(stored.creditLimitCents, accountCurrency, locale) : null,
      statementCutOffDay: stored?.statementCutOffDay ?? null,
      paymentDueDay: stored?.paymentDueDay ?? null,
      termMonths: stored?.termMonths ?? null,
      aval: stored?.avalCents != null ? amountToInput(stored.avalCents, accountCurrency, locale) : null,
    },
  });

  const onActionError = useActionErrorToast();

  // Two hooks, not one behind a ternary, and neither carries `onSuccess`: the
  // create path chains both actions by hand and only closes once terms land.
  const createAccount = useAction(createAccountAction, {
    onError: onActionError,
  });
  // Why the last submit failed: someone else's terms landed first, or ours did not.
  const [refusal, setRefusal] = useState<"errors.stale" | "termsNotSaved" | null>(null);
  const saveLoanTerms = useAction(saveDebtTermsAction, {
    onError: (result) => {
      if (result.error.serverError === "errors.stale") setRefusal("errors.stale");
      else onActionError(result);
    },
  });

  const createCard = useAction(createCardAction, { onError: onActionError });
  // The cupo is saved alone, guarded by the one the form last saw (RF-322).
  const saveLimit = useAction(saveCardLimitAction, {
    onError: (result) => {
      if (result.error.serverError === "errors.stale") setRefusal("errors.stale");
      else onActionError(result);
    },
  });
  const saveTerms = saveLoanTerms;

  const isPending =
    createAccount.isPending || createCard.isPending || saveLoanTerms.isPending || saveLimit.isPending;
  // The cupo a create just wrote: a retry of the terms guards its own cupo save against it.
  const [writtenLimit, setWrittenLimit] = useState<number | null>(null);

  // Drives which minimum input shows; the toggle nulls the other value so the
  // schema's amount-XOR-percentage check can never fail through this form.
  const minimumMode = useWatch({ control: form.control, name: "minimumMode" });
  // The currency a new debt settles in decides how its amounts are typed (RF-121).
  const pickedCurrency = useWatch({ control: form.control, name: "settlementCurrency" });
  // What the amount says it is: owed today, or owed on the day the debt began when that was earlier.
  const since = useWatch({ control: form.control, name: "balanceOn" });
  const currency = isCreate ? pickedCurrency : accountCurrency;

  function termsInput(values: DebtFormValues, accountId: string): DebtTermsInput & { replace?: boolean } {
    return {
      accountId,
      debtKind: isLoan ? "installment" : "revolving",
      // Blank is no rate on a card; a loan never reaches here without one.
      annualRate: values.annualRate.trim() === "" ? undefined : values.annualRate,
      minimumPayment: values.minimumPayment,
      minimumPaymentPct: values.minimumPaymentPct,
      // A card's cupo is saved apart (`saveLimitFor`), guarded; leaving it out keeps the stored one.
      creditLimit: isLoan ? values.creditLimit : null,
      statementCutOffDay: values.statementCutOffDay,
      paymentDueDay: values.paymentDueDay,
      termMonths: values.termMonths,
      aval: values.aval,
      // A debt that already carried terms is edited, not completed: the form held what was stored.
      ...(stored ? { replace: true } : {}),
    };
  }

  // A refusal returns no data and a dead request throws: both leave the account
  // in place and put the dialog on its terms.
  async function saveTermsFor(values: DebtFormValues, accountId: string, openedLimit: number | null) {
    try {
      const saved = await saveTerms.executeAsync(termsInput(values, accountId));
      if (!saved?.data) return false;
      if (isLoan) return true;
      // Only a cupo the person changed is written, and against the one the form opened on: someone else's change
      // in between reads as stale instead of being undone.
      const typed = values.creditLimit === null ? null : parseAmount(values.creditLimit);
      if (typed === null || typed === openedLimit) return true;
      const limit = await saveLimit.executeAsync({
        accountId,
        creditLimit: values.creditLimit as string,
        expectedLimitCents: openedLimit,
      });
      return Boolean(limit?.data);
    } catch {
      return false;
    }
  }

  async function onSubmit(values: DebtFormValues) {
    setRefusal(null);
    let accountId = createdId ?? account?.accountId ?? values.accountId;
    let openedLimit = createdId ? writtenLimit : (stored?.creditLimitCents ?? null);
    if (isCreate) {
      // Step one: the account. A liability's opening balance is submitted as a
      // positive string in the currency it settles in; the query signs it
      // negative from its kind.
      const accountFields = {
        name: values.name,
        kind: "liability",
        subtype,
        placement: values.placement,
        institution: values.institution,
        lastFour: isLoan || values.lastFour === "" ? undefined : values.lastFour,
        settlementCurrency: values.settlementCurrency,
        amount: values.amount,
        balanceOn: values.balanceOn,
      } satisfies CreateAccountInput;
      // A card lands with its cupo in the same write (RF-322).
      const created = isLoan
        ? await createAccount.executeAsync(accountFields)
        : await createCard.executeAsync({ ...accountFields, creditLimit: values.creditLimit });

      const createdAccountId = created?.data?.accountId;
      if (!createdAccountId) return;
      accountId = createdAccountId;
      // The account carries the cupo typed: the terms step has nothing left to change unless it is edited again.
      openedLimit = isLoan || values.creditLimit === null ? null : parseAmount(values.creditLimit);
      setWrittenLimit(openedLimit);
    }

    form.setValue("accountId", accountId);
    // Step two: its terms. A failure keeps the account and holds its id, so the
    // next submit saves terms only (RF-78).
    if (!(await saveTermsFor(values, accountId, openedLimit))) {
      if (isCreate) onCreated(accountId);
      setRefusal((current) => current ?? "termsNotSaved");
      return;
    }

    toast.success(t("saved"));
    onOpenChange(false);
  }

  const optional = (
    <Text size="2" weight="regular" color="gray">
      {tKey("common.optional")}
    </Text>
  );

  // A day of the month, typed as a number: blank is none.
  function dayField(name: "statementCutOffDay" | "paymentDueDay" | "termMonths", id: string, label: string, hint?: string) {
    return (
      <Controller
        name={name}
        control={form.control}
        render={({ field, fieldState }) => (
          <Field invalid={fieldState.invalid}>
            <FieldLabel htmlFor={id}>
              <Flex as="span" align="center" gap="1">
                {label}
                {optional}
              </Flex>
            </FieldLabel>
            <FieldControl>
              <TextField.Root
                id={id}
                size="3"
                inputMode="numeric"
                value={field.value == null ? "" : String(field.value)}
                onChange={(event) => field.onChange(event.target.value === "" ? null : Number(event.target.value))}
                onBlur={field.onBlur}
                disabled={isPending}
              />
            </FieldControl>
            {hint && <FieldDescription>{hint}</FieldDescription>}
            <FieldMessage error={fieldState.error} />
          </Field>
        )}
      />
    );
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup>
        {refusal === "termsNotSaved" && (
          <Text as="div" role="alert" size="2" color="red">
            {t("errors.termsNotSaved")}
          </Text>
        )}
        {isCreate ? (
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid}>
                <FieldLabel htmlFor="debt-name">{t("nameLabel")}</FieldLabel>
                <FieldControl>
                  <TextField.Root
                    {...field}
                    id="debt-name"
                    size="3"
                    autoFocus
                    autoComplete="off"
                    disabled={isPending}
                  />
                </FieldControl>
                <FieldMessage error={fieldState.error} />
              </Field>
            )}
          />
        ) : (
          // The account already exists; its name is fixed and what it owes is
          // derived, so terms never write a balance.
          <Field>
            <FieldLabel>{t("nameLabel")}</FieldLabel>
            <Text size="3">{account?.name ?? form.getValues("name")}</Text>
          </Field>
        )}

        {/* The group placement only exists when the caller has a group: without
            one the option would name a home the account cannot land in. */}
        {isCreate && hasGroup && (
          <Controller
            name="placement"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid}>
                <FieldLabel id="debt-placement-label">{t("placementLabel")}</FieldLabel>
                <FieldControl>
                  <SegmentedControl.Root
                    size="3"
                    value={field.value}
                    onValueChange={field.onChange}
                    aria-labelledby="debt-placement-label"
                  >
                    <SegmentedControl.Item value="personal">{t("placementPersonal")}</SegmentedControl.Item>
                    <SegmentedControl.Item value="group">{t("placementGroup")}</SegmentedControl.Item>
                  </SegmentedControl.Root>
                </FieldControl>
                <FieldMessage error={fieldState.error} />
              </Field>
            )}
          />
        )}

        <Grid columns={{ initial: "1", sm: "2" }} gap="4">
        {isCreate && (
          <Controller
            name="institution"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid}>
                <FieldLabel htmlFor="debt-institution">
                  <Flex as="span" align="center" gap="1">
                    {t("institutionLabel")}
                    {optional}
                  </Flex>
                </FieldLabel>
                <FieldControl>
                  <TextField.Root
                    {...field}
                    id="debt-institution"
                    size="3"
                    autoComplete="organization"
                    disabled={isPending}
                  />
                </FieldControl>
                <FieldMessage error={fieldState.error} />
              </Field>
            )}
          />
        )}

        {isCreate && !isLoan && (
          <Controller
            name="lastFour"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid}>
                <FieldLabel htmlFor="debt-last-four">
                  <Flex as="span" align="center" gap="1">
                    {t("lastFourLabel")}
                    {optional}
                  </Flex>
                </FieldLabel>
                <FieldControl>
                  <TextField.Root
                    {...field}
                    id="debt-last-four"
                    size="3"
                    inputMode="numeric"
                    maxLength={4}
                    autoComplete="off"
                    disabled={isPending}
                  />
                </FieldControl>
                <FieldDescription>{t("lastFourDescription")}</FieldDescription>
                <FieldMessage error={fieldState.error} />
              </Field>
            )}
          />
        )}
        </Grid>

        <Grid columns={{ initial: "1", sm: "2" }} gap="4">
        {/* Above the amounts because it decides how they read (RF-121). */}
        {isCreate && (
          <Controller
            name="settlementCurrency"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid}>
                <FieldLabel htmlFor="debt-currency">{t("currencyLabel")}</FieldLabel>
                <Select.Root size="3" value={field.value} onValueChange={field.onChange} disabled={isPending}>
                  <FieldControl>
                    <Select.Trigger id="debt-currency" />
                  </FieldControl>
                  <Select.Content position="popper">
                    {OFFERED_CURRENCIES.map((code) => (
                      <Select.Item key={code} value={code}>
                        {code}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
                <FieldMessage error={fieldState.error} />
              </Field>
            )}
          />
        )}

        {isCreate && (
          <Controller
            name="amount"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid}>
                <FieldLabel htmlFor="debt-amount">{t(since < todayInBogota() ? "owedOnLabel" : "owedTodayLabel")}</FieldLabel>
                <FieldControl>
                  <AmountField
                    {...field}
                    id="debt-amount"
                    size="3"
                    inputMode={amountInputMode(currency)}
                    disabled={isPending}
                  />
                </FieldControl>
                <FieldMessage error={fieldState.error} />
              </Field>
            )}
          />
        )}
        </Grid>

        {isCreate && (
          <Controller
            name="balanceOn"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid}>
                <FieldLabel htmlFor="debt-since">{t("sinceLabel")}</FieldLabel>
                <FieldControl>
                  <DateInput {...field} id="debt-since" size="3" disabled={isPending} />
                </FieldControl>
                <FieldDescription>{t("sinceHint")}</FieldDescription>
                <FieldMessage error={fieldState.error} />
              </Field>
            )}
          />
        )}

        {isLoan ? (
          <>
            <Controller
              name="minimumPayment"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="debt-installment">{t("installmentLabel")}</FieldLabel>
                  <FieldControl>
                    <AmountField
                      id="debt-installment"
                      size="3"
                      inputMode={amountInputMode(currency)}
                      value={field.value ?? ""}
                      onChange={(event) => field.onChange(event.target.value || null)}
                      onBlur={field.onBlur}
                      disabled={isPending}
                    />
                  </FieldControl>
                  <FieldMessage error={fieldState.error} />
                </Field>
              )}
            />
            <Grid columns={{ initial: "1", sm: "2" }} gap="4">
              {dayField("paymentDueDay", "debt-due-day", t("dueDayLabel"))}
              {dayField("termMonths", "debt-term", t("termLabel"), t("termHint"))}
            </Grid>
          </>
        ) : (
          <>
            <Controller
              name="creditLimit"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="debt-credit-limit">
                    <Flex as="span" align="center" gap="1">
                      {t("creditLimitLabel")}
                    </Flex>
                  </FieldLabel>
                  <FieldControl>
                    <AmountField
                      id="debt-credit-limit"
                      size="3"
                      inputMode={amountInputMode(currency)}
                      value={field.value ?? ""}
                      onChange={(event) => field.onChange(event.target.value || null)}
                      onBlur={field.onBlur}
                      disabled={isPending}
                    />
                  </FieldControl>
                  <FieldDescription>{t("cupoTotalHint")}</FieldDescription>
                  <FieldMessage error={fieldState.error} />
                </Field>
              )}
            />
            <Grid columns={{ initial: "1", sm: "2" }} gap="4">
              {dayField("statementCutOffDay", "debt-cut-off-day", t("cutOffDayLabel"))}
              {dayField("paymentDueDay", "debt-due-day", t("dueDayLabel"))}
            </Grid>

            {/* The minimum is a fixed amount XOR a percentage: the toggle nulls the
                value it hides, so only one ever reaches the schema. */}
            <Controller
              name="minimumMode"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel id="debt-minimum-label">
                    <Flex as="span" align="center" gap="1">
                      {t("minimumLabel")}
                      {optional}
                    </Flex>
                  </FieldLabel>
                  <FieldControl>
                    <SegmentedControl.Root
                      size="3"
                      value={field.value}
                      onValueChange={(value) => {
                        field.onChange(value);
                        if (value === "fixed") {
                          form.setValue("minimumPaymentPct", null);
                        } else {
                          form.setValue("minimumPayment", null);
                        }
                      }}
                      aria-labelledby="debt-minimum-label"
                    >
                      <SegmentedControl.Item value="fixed">{t("minimumFixed")}</SegmentedControl.Item>
                      <SegmentedControl.Item value="pct">{t("minimumPct")}</SegmentedControl.Item>
                    </SegmentedControl.Root>
                  </FieldControl>
                </Field>
              )}
            />

            {minimumMode === "fixed" ? (
              <Controller
                name="minimumPayment"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="debt-minimum-fixed">{t("minimumFixed")}</FieldLabel>
                    <FieldControl>
                      <AmountField
                        id="debt-minimum-fixed"
                        size="3"
                        inputMode={amountInputMode(currency)}
                        value={field.value ?? ""}
                        onChange={(event) => field.onChange(event.target.value || null)}
                        onBlur={field.onBlur}
                        disabled={isPending}
                      />
                    </FieldControl>
                    <FieldMessage error={fieldState.error} />
                  </Field>
                )}
              />
            ) : (
              <Controller
                name="minimumPaymentPct"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="debt-minimum-pct">{t("minimumPct")}</FieldLabel>
                    <FieldControl>
                      <TextField.Root
                        id="debt-minimum-pct"
                        size="3"
                        inputMode="decimal"
                        value={field.value ?? ""}
                        onChange={(event) => field.onChange(event.target.value || null)}
                        onBlur={field.onBlur}
                        disabled={isPending}
                      />
                    </FieldControl>
                    <FieldMessage error={fieldState.error} />
                  </Field>
                )}
              />
            )}
          </>
        )}

        <Controller
          name="annualRate"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field invalid={fieldState.invalid}>
              <FieldLabel htmlFor="debt-rate">
                <Flex as="span" align="center" gap="1">
                  {t("annualRateLabel")}
                  {!isLoan && optional}
                </Flex>
              </FieldLabel>
              <FieldControl>
                <TextField.Root {...field} id="debt-rate" size="3" inputMode="decimal" disabled={isPending} />
              </FieldControl>
              <FieldDescription>{t("annualRateHint")}</FieldDescription>
              <FieldMessage error={fieldState.error} />
            </Field>
          )}
        />

        {refusal === "errors.stale" && (
          <Callout.Root color="red" variant="soft" role="alert">
            <Callout.Text>{tKey("errors.stale")}</Callout.Text>
          </Callout.Root>
        )}

        <Field>
          <Flex gap="3" justify="end">
            <Dialog.Close>
              <Button type="button" variant="soft" color="gray" disabled={isPending}>
                {tKey("common.cancel")}
              </Button>
            </Dialog.Close>
            <Button type="submit" disabled={isPending}>
              {isPending && <Spinner />}
              {t("save")}
            </Button>
          </Flex>
        </Field>
      </FieldGroup>
    </form>
  );
}
