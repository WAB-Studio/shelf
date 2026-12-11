"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form";
import { toast } from "sonner";

import { createAccountAction, updateAccountAction } from "@/app/actions/accounts";
import {
  Button,
  Callout,
  Dialog,
  Field,
  FieldControl,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldMessage,
  Flex,
  SegmentedControl,
  Select,
  Spinner,
  Text,
  TextField,
  TextLink,
  AmountField,
  DateInput,
} from "@/components/ui";
import type { AccountRow } from "@/db/queries/accounts";
import { BASE_CURRENCY, minorUnitExponent, OFFERED_CURRENCIES } from "@/lib/currency";
import { todayInBogota } from "@/lib/dates";
import { amountToInput } from "@/lib/money";
import { useActionErrorToast } from "@/lib/use-action-toast";
import { useFormDraft, useKeepFormDraft } from "@/lib/kept-ui";
import {
  ACCOUNT_KINDS,
  ACCOUNT_PLACEMENTS,
  ACCOUNT_SUBTYPES,
  SUBTYPES_BY_KIND,
  openAccountSchema,
  updateAccountSchema,
  type OpenAccountInput,
  type UpdateAccountInput,
} from "@/lib/validation/account";

// The message key naming each subtype's segment, kept beside the enum it maps.
const SUBTYPE_LABEL_KEYS = {
  bank: "subtypeBank",
  cash: "subtypeCash",
  card: "subtypeCard",
  loan: "subtypeLoan",
  receivable: "subtypeReceivable",
} as const;

// A Radix Select item may not carry an empty value, so "no parent" rides this sentinel.
const NO_PARENT = "none";
// The same for «nobody, it is everyone's» in the holder select (RF-181).
const NO_HOLDER = "none";

// The kind that admits a class, mirroring SUBTYPES_BY_KIND: a card or a loan is money owed,
// anything else holds value.
function kindForSubtype(
  subtype: (typeof ACCOUNT_SUBTYPES)[number],
): (typeof ACCOUNT_KINDS)[number] {
  return (SUBTYPES_BY_KIND.liability as readonly string[]).includes(subtype)
    ? "liability"
    : "asset";
}

// A superset of both schemas' shapes: the resolver strips whichever key the
// active schema does not declare, so only the fields that schema needs ever
// reach the matching action.
type AccountFormValues = {
  accountId: string;
  name: string;
  kind: (typeof ACCOUNT_KINDS)[number];
  subtype: (typeof ACCOUNT_SUBTYPES)[number];
  placement: (typeof ACCOUNT_PLACEMENTS)[number];
  isShared: boolean;
  institution: string;
  lastFour: string;
  // The id of the account this one is a pocket of; null for an account of its own (RF-173).
  parentAccountId: string | null;
  // The fund member who holds the account (RF-181); null for an account of everyone.
  holderMemberId: string | null;
  settlementCurrency: (typeof OFFERED_CURRENCIES)[number];
  amount: string;
  balanceOn: string;
  // A card's total cupo, typed on create (RF-322); null for every other class.
  creditLimit: string | null;
};

export function AccountFormDialog({
  hasGroup,
  open,
  onOpenChange,
  account,
  defaultSubtype,
  parentCandidates = [],
  members = [],
  keepAs,
}: {
  // Where the typing waits out a reload (`useDraftTarget`); absent, nothing is kept.
  keepAs?: string;
  hasGroup: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account?: AccountRow;
  // Every account the screen lists; the form keeps the ones that may hold a pocket (RF-173).
  parentCandidates?: AccountRow[];
  // The fund's members, who may hold a fund account (RF-181).
  members?: { id: string; name: string }[];
  // The class a new account starts on, when the screen was reached asking for one.
  defaultSubtype?: (typeof ACCOUNT_SUBTYPES)[number];
}) {
  const t = useTranslations("accounts");

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content>
        <Dialog.Title>{account ? t("editTitle") : t("addTitle")}</Dialog.Title>
        {/* Closing unmounts the content, and the key remounts on a change of
            subject, so the form below is always born with fresh defaults. */}
        <AccountForm
          keepAs={keepAs}
          key={account?.id ?? "create"}
          hasGroup={hasGroup}
          account={account}
          defaultSubtype={defaultSubtype}
          parentCandidates={parentCandidates}
          members={members}
          onOpenChange={onOpenChange}
        />
      </Dialog.Content>
    </Dialog.Root>
  );
}

function AccountForm({
  hasGroup,
  account,
  defaultSubtype,
  parentCandidates,
  members,
  onOpenChange,
  keepAs,
}: {
  keepAs?: string;
  hasGroup: boolean;
  account?: AccountRow;
  defaultSubtype?: (typeof ACCOUNT_SUBTYPES)[number];
  parentCandidates: AccountRow[];
  members: { id: string; name: string }[];
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("accounts");
  // Root-scoped: the keys under `common` sit outside the `accounts` namespace.
  const locale = useLocale();
  const tKey = useTranslations();

  const isEdit = !!account;
  // A save over someone else's change is refused here, in the dialog, with what was typed kept.
  const [stale, setStale] = useState(false);

  const kept = useFormDraft<AccountFormValues>(keepAs);
  const form = useForm<AccountFormValues>({
    resolver: (isEdit
      ? zodResolver(updateAccountSchema)
      : zodResolver(openAccountSchema)) as unknown as Resolver<AccountFormValues>,
    defaultValues: kept
      ? kept.values
      : account
      ? {
          accountId: account.id,
          name: account.name,
          kind: account.kind,
          subtype: account.subtype,
          // A row names its owner XOR its group; the placement is fixed on edit.
          placement: account.ownerUserId ? "personal" : "group",
          isShared: account.isShared,
          institution: account.institution ?? "",
          lastFour: account.lastFour ?? "",
          parentAccountId: account.parentAccountId ?? null,
          holderMemberId: account.holderMemberId ?? null,
          settlementCurrency: account
            .settlementCurrency as (typeof OFFERED_CURRENCIES)[number],
          // The stored integer is already in this currency's minor unit, so the
          // field shows it with the decimals that currency has and no others.
          amount: amountToInput(
            Math.abs(account.initialBalanceCents),
            account.settlementCurrency,
            locale,
          ),
          balanceOn: account.initialBalanceOn,
          creditLimit: null,
        }
      : {
          accountId: "",
          name: "",
          // The kind follows the class, so a pre-chosen card opens as a liability.
          kind: kindForSubtype(defaultSubtype ?? "bank"),
          // A new asset is a bank account unless the user picks cash (RF-56).
          subtype: defaultSubtype ?? "bank",
          placement: "personal",
          isShared: false,
          institution: "",
          lastFour: "",
          parentAccountId: null,
          holderMemberId: null,
          settlementCurrency: BASE_CURRENCY as (typeof OFFERED_CURRENCIES)[number],
          amount: "",
          balanceOn: todayInBogota(),
          creditLimit: null,
        },
  });
  useKeepFormDraft(keepAs, form);

  // Drives the amount label: it reads differently for an asset than for a debt.
  const kind = useWatch({ control: form.control, name: "kind" });
  const parentAccountId = useWatch({ control: form.control, name: "parentAccountId" });
  const parentName = parentCandidates.find((row) => row.id === parentAccountId)?.name;
  // A new pocket asks what the person sets aside of its parent, not an opening balance (RF-296).
  const carvesFromParent = !isEdit && kind === "asset" && !!parentName;
  const amountLabel = carvesFromParent
    ? t("pocketAmountLabel", { parent: parentName })
    : kind === "liability"
      ? t("openingOwedLabel")
      : t("openingBalanceLabel");

  // The control offers only the subtypes the kind admits (accounts_subtype_kind):
  // an asset stays bank-or-cash, a liability is always a card. On edit the kind is
  // locked, so this is fixed; on create it follows the kind toggle below.
  const subtypeOptions = SUBTYPES_BY_KIND[kind];

  // A parent is an open, writable asset that is no pocket itself, of the scope and currency this
  // account settles in; one that already holds pockets cannot become a pocket (RF-173).
  const placement = useWatch({ control: form.control, name: "placement" });
  const currency = useWatch({ control: form.control, name: "settlementCurrency" });
  const subtype = useWatch({ control: form.control, name: "subtype" });
  const hasPockets = !!account && parentCandidates.some((row) => row.parentAccountId === account.id);
  const parentOptions = parentCandidates.filter(
    (row) =>
      row.id !== account?.id &&
      row.kind === "asset" &&
      !row.parentAccountId &&
      !row.archivedAt &&
      row.canWrite &&
      !row.foreignOwner &&
      row.settlementCurrency === currency &&
      (row.ownerUserId !== null) === (placement === "personal"),
  );

  function onActionSuccess() {
    toast.success(t(isEdit ? "updated" : "created"));
    onOpenChange(false);
  }

  const onActionError = useActionErrorToast();

  // Two hooks, not one behind a ternary: the actions' input types differ, and
  // rules of hooks forbid picking which one to call.
  const create = useAction(createAccountAction, {
    onSuccess: onActionSuccess,
    onError: onActionError,
  });
  const update = useAction(updateAccountAction, {
    onSuccess: onActionSuccess,
    onError: (result) => {
      if (result.error.serverError === "errors.stale") setStale(true);
      else if (result.error.serverError === "accounts.errors.openingAfterMovement") {
        onActionError(result);
        form.setError("balanceOn", { type: "server", message: "accounts.errors.openingAfterMovement" });
      } else onActionError(result);
    },
  });

  const isPending = isEdit ? update.isPending : create.isPending;

  function onSubmit(values: AccountFormValues) {
    // The resolver already parsed `values` against the schema for this mode,
    // stripping the field the other mode's action does not accept.
    if (isEdit) {
      setStale(false);
      update.execute({
        ...(values as UpdateAccountInput),
        expectedUpdatedAt: account?.updatedAt,
      });
    } else {
      create.execute(values as OpenAccountInput);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup>
        <Controller
          name="name"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field invalid={fieldState.invalid}>
              <FieldLabel htmlFor="account-name">{t("nameLabel")}</FieldLabel>
              <FieldControl>
                <TextField.Root
                  {...field}
                  id="account-name"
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
        {isEdit && (
          <Field>
            {/* Not labelable: a read-only Text names nothing a <label> can target. */}
            <FieldLabel>{t("kindLabel")}</FieldLabel>
            {/* Kind is absent from the update grant: a control here would
                promise a change the database refuses. */}
            <Text size="3">
              {account.kind === "liability" ? t("kindLiability") : t("kindAsset")}
            </Text>
            <FieldDescription>{t("kindLocked")}</FieldDescription>
          </Field>
        )}
        {/* What the account is (RF-56): bank, cash, or a card. The options are
            filtered to the kind, so a card never sits under an asset. */}
        <Controller
          name="subtype"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field invalid={fieldState.invalid}>
              <FieldLabel id="account-subtype-label">{t("subtypeLabel")}</FieldLabel>
              <FieldControl>
                <SegmentedControl.Root
                  size="3"
                  value={field.value}
                  onValueChange={(value) => {
                    field.onChange(value);
                    // A cupo belongs to a card alone; the schema refuses it anywhere else.
                    if (value !== "card") form.setValue("creditLimit", null);
                  }}
                  aria-labelledby="account-subtype-label"
                >
                  {subtypeOptions.map((subtype) => (
                    <SegmentedControl.Item key={subtype} value={subtype}>
                      {t(SUBTYPE_LABEL_KEYS[subtype])}
                    </SegmentedControl.Item>
                  ))}
                </SegmentedControl.Root>
              </FieldControl>
              <FieldMessage error={fieldState.error} />
            </Field>
          )}
        />
        {/* A card or a loan is a debt with its own form, in Deudas (RF-286): Cuentas adds what a person holds. */}
        {!isEdit && (
          <Text as="div" size="2" color="gray">
            {t("debtHint")}{" "}
            <TextLink href="/planning/debts" size="2">
              {t("debtHintLink")}
            </TextLink>
          </Text>
        )}
        {/* Placement is set at creation and immutable after (RF-60): a personal
            account is the caller's own; a group account is offered only when they
            belong to one. On edit the picker is gone, like `kind`. */}
        {!isEdit && hasGroup && (
          <Controller
            name="placement"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid}>
                <FieldLabel htmlFor="account-owner">{t("ownerLabel")}</FieldLabel>
                <Select.Root
                  size="3"
                  value={field.value}
                  onValueChange={(value) => {
                    field.onChange(value);
                    // A holder belongs to a fund account only.
                    if (value === "personal") form.setValue("holderMemberId", null);
                  }}
                  disabled={isPending}
                >
                  <FieldControl>
                    <Select.Trigger id="account-owner" />
                  </FieldControl>
                  <Select.Content position="popper">
                    <Select.Item value="personal">
                      {t("ownerPersonal")}
                    </Select.Item>
                    <Select.Item value="group">{t("ownerFund")}</Select.Item>
                  </Select.Content>
                </Select.Root>
                <FieldMessage error={fieldState.error} />
              </Field>
            )}
          />
        )}
        {/* Optional: an asset may sit inside a savings account of the same scope and currency (RF-173). */}
        {kind === "asset" && !hasPockets && (
          <Controller
            name="parentAccountId"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid}>
                <FieldLabel htmlFor="account-parent">{t("parentLabel")}</FieldLabel>
                <Select.Root
                  size="3"
                  value={field.value ?? NO_PARENT}
                  onValueChange={(value) => field.onChange(value === NO_PARENT ? null : value)}
                  disabled={isPending}
                >
                  <FieldControl>
                    <Select.Trigger id="account-parent" />
                  </FieldControl>
                  <Select.Content position="popper">
                    <Select.Item value={NO_PARENT}>{t("parentNone")}</Select.Item>
                    {parentOptions.map((row) => (
                      <Select.Item key={row.id} value={row.id}>
                        {row.name}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
                <FieldDescription>{t("parentDescription")}</FieldDescription>
                <FieldMessage error={fieldState.error} />
              </Field>
            )}
          />
        )}
        {/* Only a fund account has a holder: the member whose name it is in (RF-181). */}
        {placement === "group" && members.length > 0 && (
          <Controller
            name="holderMemberId"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid}>
                <FieldLabel htmlFor="account-holder">{t("holderLabel")}</FieldLabel>
                <Select.Root
                  size="3"
                  value={field.value ?? NO_HOLDER}
                  onValueChange={(value) => field.onChange(value === NO_HOLDER ? null : value)}
                  disabled={isPending}
                >
                  <FieldControl>
                    <Select.Trigger id="account-holder" />
                  </FieldControl>
                  <Select.Content position="popper">
                    <Select.Item value={NO_HOLDER}>{t("holderNone")}</Select.Item>
                    {members.map((member) => (
                      <Select.Item key={member.id} value={member.id}>
                        {member.name}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
                <FieldDescription>{t("holderDescription")}</FieldDescription>
                <FieldMessage error={fieldState.error} />
              </Field>
            )}
          />
        )}
        <Controller
          name="institution"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field invalid={fieldState.invalid}>
              <FieldLabel htmlFor="account-institution">
                <Flex as="span" align="center" gap="1">
                  {t("institutionLabel")}
                  <Text size="2" weight="regular" color="gray">
                    {tKey("common.optional")}
                  </Text>
                </Flex>
              </FieldLabel>
              <FieldControl>
                <TextField.Root
                  {...field}
                  id="account-institution"
                  size="3"
                  autoComplete="organization"
                  disabled={isPending}
                />
              </FieldControl>
              <FieldMessage error={fieldState.error} />
            </Field>
          )}
        />
        <Controller
          name="lastFour"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field invalid={fieldState.invalid}>
              <FieldLabel htmlFor="account-last-four">
                <Flex as="span" align="center" gap="1">
                  {t("lastFourLabel")}
                  <Text size="2" weight="regular" color="gray">
                    {tKey("common.optional")}
                  </Text>
                </Flex>
              </FieldLabel>
              <FieldControl>
                <TextField.Root
                  {...field}
                  id="account-last-four"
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
        {/* Above the amount because it decides how the amount reads (RF-121):
            "10,50" is a dollar figure and no peso figure at all. */}
        <Controller
          name="settlementCurrency"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field invalid={fieldState.invalid}>
              <FieldLabel htmlFor="account-currency">
                {t("settlementCurrencyLabel")}
              </FieldLabel>
              <Select.Root
                size="3"
                value={field.value}
                onValueChange={field.onChange}
                disabled={isPending}
              >
                <FieldControl>
                  <Select.Trigger id="account-currency" />
                </FieldControl>
                <Select.Content position="popper">
                  {OFFERED_CURRENCIES.map((currency) => (
                    <Select.Item key={currency} value={currency}>
                      {currency}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
              <FieldDescription>{t("settlementCurrencyHint")}</FieldDescription>
              <FieldMessage error={fieldState.error} />
            </Field>
          )}
        />
        <Controller
          name="amount"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field invalid={fieldState.invalid}>
              <FieldLabel htmlFor="account-amount">{amountLabel}</FieldLabel>
              <FieldControl>
                <AmountField
                  {...field}
                  id="account-amount"
                  size="3"
                  inputMode="numeric"
                  disabled={isPending}
                />
              </FieldControl>
              <FieldMessage error={fieldState.error} />
            </Field>
          )}
        />
        {!isEdit && subtype === "card" && (
          <Controller
            name="creditLimit"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid}>
                <FieldLabel htmlFor="account-credit-limit">{tKey("debts.creditLimitLabel")}</FieldLabel>
                <FieldControl>
                  <AmountField
                    id="account-credit-limit"
                    size="3"
                    inputMode={minorUnitExponent(currency) > 0 ? "decimal" : "numeric"}
                    value={field.value ?? ""}
                    onChange={(event) => field.onChange(event.target.value || null)}
                    onBlur={field.onBlur}
                    disabled={isPending}
                  />
                </FieldControl>
                <FieldDescription>{tKey("debts.cupoTotalHint")}</FieldDescription>
                <FieldMessage error={fieldState.error} />
              </Field>
            )}
          />
        )}
        <Controller
          name="balanceOn"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field invalid={fieldState.invalid}>
              <FieldLabel htmlFor="account-balance-on">
                {carvesFromParent ? t("pocketDateLabel") : t("openingBalanceOnLabel")}
              </FieldLabel>
              <FieldControl>
                <DateInput
                  {...field}
                  id="account-balance-on"
                  size="3"
                  disabled={isPending}
                />
              </FieldControl>
              <FieldMessage error={fieldState.error} />
            </Field>
          )}
        />

        {stale && (
          <Callout.Root color="red" variant="soft" role="alert">
            <Callout.Text>{tKey("errors.stale")}</Callout.Text>
          </Callout.Root>
        )}

        <Field>
          <Flex gap="3" justify="end">
            <Dialog.Close>
              <Button
                type="button"
                variant="soft"
                color="gray"
                disabled={isPending}
              >
                {tKey("common.cancel")}
              </Button>
            </Dialog.Close>
            <Button type="submit" disabled={isPending}>
              {isPending && <Spinner />}
              {tKey("common.save")}
            </Button>
          </Flex>
        </Field>
      </FieldGroup>
    </form>
  );
}
