import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { Consent } from "@/components/oauth/consent";
import { Centered, Text, Title } from "@/components/ui";
import { env } from "@/lib/env";
import { findClient } from "@/lib/oauth/grants";
import { servedOrigins } from "@/lib/oauth/hosts";
import { authorizeReturn } from "@/lib/oauth/return";
import { getPerson } from "@/lib/session";
import { authorizationRequestSchema } from "@repo/mcp-oauth/authorize";
import { redirectAllowed } from "@repo/mcp-oauth/clients";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("consent");
  return { title: t("title") };
}

// RC-16: a signed-out person signs in and comes back to this very request.
export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [query, t, person] = await Promise.all([searchParams, getTranslations("consent"), getPerson()]);
  if (person === null) redirect(`/entrar?next=${encodeURIComponent(authorizeReturn(query))}`);

  const parsed = authorizationRequestSchema(servedOrigins(env.NEXT_PUBLIC_SITE_URL)).safeParse(query);
  const client = parsed.success ? await findClient(parsed.data.client_id) : null;
  if (!parsed.success || !client || !redirectAllowed(client, parsed.data.redirect_uri)) {
    return (
      <Centered>
        <Title>{t("invalidTitle")}</Title>
        <Text error>{t("invalid")}</Text>
      </Centered>
    );
  }

  return (
    <Centered>
      <Consent request={parsed.data} />
    </Centered>
  );
}
