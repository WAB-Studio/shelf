import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SignInForm } from "@/components/screens/sign-in-form";
import { Brand, Centered, Title } from "@/components/ui";
import { safeNext } from "@/lib/oauth/return";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("signIn");
  return { title: t("title") };
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const [{ error, next }, t, common] = await Promise.all([searchParams, getTranslations("signIn"), getTranslations("common")]);
  return (
    <Centered>
      <Brand name={common("brand")} label={common("mark")} />
      <Title>{t("title")}</Title>
      <SignInForm initialFailure={error === undefined ? null : error === "notAllowed" ? "notAllowed" : "linkInvalid"} next={safeNext(next)} />
    </Centered>
  );
}
