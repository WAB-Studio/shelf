"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useAction } from "next-safe-action/hooks";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { toast } from "sonner";

import { createMemberAction, updateMemberAction } from "@/app/actions/members";
import {
  Button,
  Dialog,
  Field,
  FieldControl,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldMessage,
  Flex,
  Spinner,
  TextField,
} from "@/components/ui";
import { useActionErrorToast } from "@/lib/use-action-toast";
import { createMemberSchema, updateMemberSchema } from "@/lib/validation/member";
import { useFormDraft, useKeepFormDraft } from "@/lib/kept-ui";

type FormValues = { memberId?: string; name: string; email?: string };

type Member = { id: string; name: string; invitable: boolean };

const EMAIL_FIELD_REFUSALS: ReadonlySet<string> = new Set([
  "members.errors.emailTaken",
  "members.errors.alreadyMember",
  "errors.domainUndeliverable",
]);

// Sends a refusal that belongs to the address to the field; false leaves it to the toast.
function routeEmailRefusal(
  serverError: string | undefined,
  setError: (name: "email", error: { message: string }) => void,
) {
  if (!serverError || !EMAIL_FIELD_REFUSALS.has(serverError)) return false;
  setError("email", { message: serverError });
  return true;
}

export function MemberFormDialog({
  open,
  onOpenChange,
  member,
  withEmail = true,
  keepAs,
}: {
  // Where the typing waits out a reload (`useDraftTarget`); absent, nothing is kept.
  keepAs?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member?: Member;
  withEmail?: boolean;
}) {
  const t = useTranslations("members");

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content>
        <Flex direction="column" gap="4">
          <Dialog.Title>{t(member ? "editTitle" : "addTitle")}</Dialog.Title>
          {/* Closing unmounts the content, and the key remounts on a change of
              subject, so the form below is always born with fresh defaults. */}
          <MemberForm
          keepAs={keepAs}
            key={member?.id ?? "create"}
            member={member}
            withEmail={withEmail}
            onOpenChange={onOpenChange}
          />
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}

function MemberForm({
  member,
  withEmail,
  onOpenChange,
  keepAs,
}: {
  keepAs?: string;
  member?: Member;
  withEmail: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("members");
  // Root-scoped: `common` is a full catalogue path, not this component's namespace.
  const tKey = useTranslations();
  const isEdit = !!member;
  const schema = member ? updateMemberSchema : createMemberSchema;

  const kept = useFormDraft<FormValues>(keepAs);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema) as Resolver<FormValues>,
    defaultValues: kept
      ? kept.values
      : member
      ? { memberId: member.id, name: member.name, email: "" }
      : { name: "", email: "" },
  });
  useKeepFormDraft(keepAs, form);

  function onActionSuccess() {
    toast.success(t(isEdit ? "updated" : "created"));
    onOpenChange(false);
  }

  const onActionError = useActionErrorToast();

  // Two hooks, not one behind a ternary: the actions' input types differ, and
  // rules of hooks forbid picking which one to call.
  const create = useAction(createMemberAction, {
    onSuccess({ data }) {
      onActionSuccess();
      // A failed send still lands the member as pending; surface it, don't fail.
      if (data?.inviteEmailFailed) toast.warning(tKey("onboarding.inviteStep.emailFailed"));
    },
    onError(args) {
      // Refusals that belong to the address: keep the dialog and the typing.
      if (routeEmailRefusal(args.error.serverError, form.setError)) return;
      onActionError(args);
    },
  });
  const update = useAction(updateMemberAction, {
    onSuccess({ data }) {
      onActionSuccess();
      if (data?.inviteEmailFailed) toast.warning(t("editEmailFailed"));
    },
    onError(args) {
      if (routeEmailRefusal(args.error.serverError, form.setError)) return;
      onActionError(args);
    },
  });

  const isPending = isEdit ? update.isPending : create.isPending;

  function onSubmit(values: FormValues) {
    if (isEdit) {
      update.execute(
        member!.invitable
          ? { memberId: values.memberId!, name: values.name, email: values.email }
          : { memberId: values.memberId!, name: values.name },
      );
    } else {
      create.execute(withEmail ? { name: values.name, email: values.email } : { name: values.name });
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
              <FieldLabel htmlFor="member-name">{t("nameLabel")}</FieldLabel>
              <FieldControl>
                <TextField.Root
                  {...field}
                  id="member-name"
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
        {(isEdit ? member.invitable : withEmail) && (
          <Controller
            name="email"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field invalid={fieldState.invalid}>
                <FieldLabel htmlFor="member-email">{t("emailLabel")}</FieldLabel>
                <FieldControl>
                  <TextField.Root
                    {...field}
                    id="member-email"
                    type="email"
                    size="3"
                    autoComplete="off"
                    disabled={isPending}
                  />
                </FieldControl>
                <FieldDescription>{t("emailHint")}</FieldDescription>
                <FieldMessage error={fieldState.error} />
              </Field>
            )}
          />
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
