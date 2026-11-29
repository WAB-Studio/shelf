"use server";

import { env } from "@/lib/env";
import { findClient, issueCode } from "@/lib/oauth/grants";
import { servedOrigin, servedOrigins } from "@/lib/oauth/hosts";
import { getPerson } from "@/lib/session";
import { headers } from "next/headers";
import { authorizationRequestSchema, redirectBack } from "@repo/mcp-oauth/authorize";
import { redirectAllowed } from "@repo/mcp-oauth/clients";

export type ConsentResult = { ok: true; redirectTo: string } | { ok: false; error: "signedOut" | "requestInvalid" };

// A client this server never registered, or a redirect it did not register, is refused before any redirect:
// the person is never sent to an address the request alone named.
async function registered(input: unknown) {
  const parsed = authorizationRequestSchema(servedOrigins(env.NEXT_PUBLIC_SITE_URL)).safeParse(input);
  if (!parsed.success) return null;
  const client = await findClient(parsed.data.client_id);

  return client && redirectAllowed(client, parsed.data.redirect_uri) ? { request: parsed.data, client } : null;
}

// The `iss` the client checks is the issuer it discovered, the host it reached us on.
async function issuer(): Promise<string> {
  return servedOrigin((await headers()).get("host"), env.NEXT_PUBLIC_SITE_URL);
}

/** «Permitir» (RC-16): issues a code for the signed-in person and says where to send them. */
export async function approveConsent(input: unknown): Promise<ConsentResult> {
  const [person, found] = await Promise.all([getPerson(), registered(input)]);
  if (person === null) return { ok: false, error: "signedOut" };
  if (found === null) return { ok: false, error: "requestInvalid" };

  const code = await issueCode({ clientId: found.client.id, challenge: found.request.code_challenge, redirectUri: found.request.redirect_uri });

  return { ok: true, redirectTo: redirectBack(found.request, { code, iss: await issuer() }) };
}

/** «Cancelar»: sends the person back to a registered client with `access_denied`; no code is written. */
export async function denyConsent(input: unknown): Promise<ConsentResult> {
  const found = await registered(input);
  if (found === null) return { ok: false, error: "requestInvalid" };

  return { ok: true, redirectTo: redirectBack(found.request, { error: "access_denied", iss: await issuer() }) };
}
