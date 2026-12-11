"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { useTranslations } from "next-intl";

import { sendSignInCode, verifySignInCode, type SendCodeResult, type VerifyCodeResult } from "@/app/actions/sign-in";
import { Button, Field, Form, Stack, Text } from "@/components/ui";
import { dropSignIn, keepSignIn, pendingSignIn, subscribeNothing } from "@/lib/drafts";
import { signInCodeSchema, signInEmailSchema } from "@/lib/email";

export type Failure = Extract<SendCodeResult, { ok: false }>["error"] | VerifyCodeResult["error"] | "linkInvalid";

// RC-27: an address, then the six digits it was sent.
export function SignInForm({ initialFailure, next }: { initialFailure: Failure | null; next: string | null }) {
  const t = useTranslations("signIn");
  // A reload after the send opens on the code step; the server cannot know, so it draws the address step.
  const sentTo = useSyncExternalStore(subscribeNothing, pendingSignIn, () => null);
  const [typedEmail, setEmail] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [sentHere, setSent] = useState<boolean | null>(null);
  const email = typedEmail ?? sentTo ?? "";
  const sent = sentHere ?? sentTo !== null;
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
        if (result.ok) {
          keepSignIn(email);
          setSent(true);
        }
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
    // A success redirects and may never resolve: the kept address goes first, held in state meanwhile, and comes back
    // on a refusal.
    setEmail(email);
    setSent(true);
    dropSignIn();
    startTransition(async () => {
      try {
        const result = await verifySignInCode(email, code, next);
        if (result) {
          keepSignIn(email);
          setFailure(result.error);
        }
      } catch {
        keepSignIn(email);
        setFailure("codeInvalid");
      }
    });
  }

  function changeAddress() {
    setEmail(email);
    dropSignIn();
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
