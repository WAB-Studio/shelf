"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { sendSignInCode, verifySignInCode, type SendCodeResult, type VerifyCodeResult } from "@/app/actions/sign-in";
import { Button, Field, Form, Stack, Text } from "@/components/ui";
import { signInCodeSchema, signInEmailSchema } from "@/lib/email";

export type Failure = Extract<SendCodeResult, { ok: false }>["error"] | VerifyCodeResult["error"] | "linkInvalid";

// RC-27: an address, then the six digits it was sent.
export function SignInForm({ initialFailure, next }: { initialFailure: Failure | null; next: string | null }) {
  const t = useTranslations("signIn");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(initialFailure);
  const [pending, startTransition] = useTransition();

  function askCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!signInEmailSchema.safeParse(email).success) {
      setFailure("emailInvalid");
      return;
    }
    startTransition(async () => {
      try {
        const result = await sendSignInCode(email, next);
        setFailure(result.ok ? null : result.error);
        if (result.ok) setSent(true);
      } catch {
        setFailure("sendFailed");
      }
    });
  }

  function sendCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!signInCodeSchema.safeParse(code).success) {
      setFailure("codeInvalid");
      return;
    }
    startTransition(async () => {
      try {
        // A success redirects and resolves to nothing.
        const result = await verifySignInCode(email, code, next);
        if (result) setFailure(result.error);
      } catch {
        setFailure("codeInvalid");
      }
    });
  }

  function changeAddress() {
    setSent(false);
    setCode("");
    setFailure(null);
  }

  const refusal = failure === null ? null : <Text error>{t(failure)}</Text>;

  if (sent) {
    return (
      <Stack>
        <Text>{t("codeSent")}</Text>
        <Form noValidate onSubmit={sendCode}>
          <Field label={t("code")} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value)} required />
          {refusal}
          <Button type="submit" disabled={pending}>{pending ? t("verifying") : t("verify")}</Button>
        </Form>
        <Button type="button" variant="ghost" onClick={changeAddress}>{t("otherAddress")}</Button>
      </Stack>
    );
  }

  return (
    <Stack>
      <Text>{t("intro")}</Text>
      <Form noValidate onSubmit={askCode}>
        <Field type="email" autoComplete="email" label={t("email")} value={email} onChange={(event) => setEmail(event.target.value)} required />
        {refusal}
        <Button type="submit" disabled={pending}>{pending ? t("sending") : t("sendCode")}</Button>
      </Form>
    </Stack>
  );
}
