import { AuthClient, isAuthRetryableFetchError } from "@supabase/supabase-js";

import type { SupabaseConfig } from "./client";
import { userOf, type SessionUser } from "./user";

// `Bearer` and three base64url segments: what an access token is and no app key (`whk_`, `ndk_`, `tl_`) can be.
const ACCESS_TOKEN = /^Bearer\s+([\w-]+\.[\w-]+\.[\w-]+)\s*$/i;

/**
 * What a door learns from `Authorization`: no access token in it (`undefined`, so the app's key path decides), a token
 * that opens nothing (`null`), the person it names, or `"unavailable"` when Auth or the allow-list did not answer.
 */
export type AccessTokenCaller = SessionUser | null | undefined | "unavailable";

/**
 * A door's check for `Authorization: Bearer <Supabase access token>`: one sign-in to the shared project opens every
 * app's MCP. Build it once per module, so the project's signing keys are fetched once and kept.
 *
 * `getClaims` checks the signature against the project's JWKS (or asks Auth itself for a symmetric key) and the
 * expiry; the issuer, audience and role are checked here, and the person must be on the app's own allow-list, as a
 * key's owner had to be to mint it.
 *
 * A signed-out session's token still opens the door until it expires: the JWKS check never asks Auth.
 */
export function accessTokenVerifier(
  config: SupabaseConfig,
  isAllowed: (email: string) => Promise<boolean>,
): (authorization: string | null) => Promise<AccessTokenCaller> {
  const issuer = `${config.url.replace(/\/+$/, "")}/auth/v1`;
  const auth = new AuthClient({
    url: issuer,
    headers: { apikey: config.publishableKey },
    fetch: config.fetch,
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  });

  return async (authorization) => {
    const token = ACCESS_TOKEN.exec(authorization ?? "")?.[1];
    if (!token) return undefined;

    // `getClaims` returns Auth's refusals and throws only on what it cannot read, which is a bad token too.
    const { data, error } = await auth.getClaims(token).catch(() => ({ data: null, error: null }));
    if (isAuthRetryableFetchError(error)) return "unavailable";
    if (!data) return null;

    const { iss, aud, role } = data.claims;
    const audience = Array.isArray(aud) ? aud : [aud];
    if (iss !== issuer || role !== "authenticated" || !audience.includes("authenticated")) return null;

    const user = userOf(data.claims);
    if (!user) return null;
    try {
      return (await isAllowed(user.email)) ? user : null;
    } catch {
      return "unavailable";
    }
  };
}

// Not a bad token, so not a 401 that would send the client to sign in again.
export function unavailable(): Response {
  return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
}
