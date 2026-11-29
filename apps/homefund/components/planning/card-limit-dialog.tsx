"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { saveCardLimitAction } from "@/app/actions/cards";
import {
  AmountField,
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
  Spinner,
} from "@/components/ui";
import { minorUnitExponent, type CurrencyCode } from "@/lib/currency";
import type { Locale } from "@/lib/locales";
import { amountToInput } from "@/lib/money";
import { useActionErrorToast } from "@/lib/use-action-toast";
import { cardLimitSchema, type CardLimitInput } from "@/lib/validation/debt-terms";

type CardLimitTarget = {
  accountId: string;
  name: string;
  // The card's own currency, typed in its own minor unit.
  currency: CurrencyCode;
  creditLimitCents: number | null;
};

/**
 * «Cambiar cupo» (RF-322): the cupo of one card and nothing else. It opens on the cupo the screen read, which the
 * save sends back as the one it expects, so a cupo someone else changed meanwhile is refused inside the dialog.
 */
export function CardLimitDialog({
  open,
  onOpenChange,
  card,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card: CardLimitTarget;
}) {
  const t = useTranslations("debts");

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content>
        <Dialog.Title>{t("cupoTitle", { name: card.name })}</Dialog.Title>
        {/* Closing unmounts the content, so the field is always born on the stored cupo. */}
        <CardLimitForm key={card.accountId} card={card} onOpenChange={onOpenChange} />
      </Dialog.Content>
    </Dialog.Root>
  );
}

function CardLimitForm({
  card,
  onOpenChange,
}: {
  card: CardLimitTarget;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("debts");
  const tKey = useTranslations();
  const locale = useLocale() as Locale;
  const onActionError = useActionErrorToast();
  const [stale, setStale] = useState(false);

  const form = useForm<CardLimitInput>({
    resolver: zodResolver(cardLimitSchema),
    defaultValues: {
      accountId: card.accountId,
      creditLimit: card.creditLimitCents === null ? "" : amountToInput(card.creditLimitCents, card.currency, locale),
      expectedLimitCents: card.creditLimitCents,
    },
  });

  const save = useAction(saveCardLimitAction, {
    onSuccess() {
      toast.success(t("cupoSaved"));
      onOpenChange(false);
    },
    onError(result) {
      if (result.error.serverError === "errors.stale") setStale(true);
      else onActionError(result);
    },
  });

  const submit = form.handleSubmit((values) => {
    setStale(false);
    save.execute(values);
  });

  return (
    <form onSubmit={submit} noValidate>
      <FieldGroup>
        <Controller
          name="creditLimit"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field invalid={fieldState.invalid}>
              <FieldLabel htmlFor="card-limit">{t("cupoTotalLabel")}</FieldLabel>
              <FieldControl>
                <AmountField
                  {...field}
                  id="card-limit"
                  size="3"
                  inputMode={minorUnitExponent(card.currency) > 0 ? "decimal" : "numeric"}
                  autoFocus
                  disabled={save.isPending}
                />
              </FieldControl>
              <FieldDescription>{t("cupoTotalHint")}</FieldDescription>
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
              <Button type="button" variant="soft" color="gray" disabled={save.isPending}>
                {tKey("common.cancel")}
              </Button>
            </Dialog.Close>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Spinner />}
              {save.isPending ? t("cupoSaving") : t("cupoSave")}
            </Button>
          </Flex>
        </Field>
      </FieldGroup>
    </form>
  );
}
