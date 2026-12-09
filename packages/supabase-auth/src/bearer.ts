import { createClient, isAuthRetryableFetchError } from "@supabase/supabase-js";

import type { SupabaseConfig } from "./client";
import { userOf, type SessionUser } from "./user";

// Three base64url segments: what an access token is and no app key (`whk_`, `ndk_`, `tl_`) can be.
const JWT_SHAPE = /^[\w-]+\.[\w-]+\.[\w-]+$/;

// The access token in `Authorization: Bearer …`, or null when the header carries anything else (an app's key).
export function accessTokenOf(header: string | null): string | null {
  const token = /^Bearer\s+(\S+)\s*$/i.exec(header ?? "")?.[1];
  return token && JWT_SHAPE.test(token) ? token : null;
}

/**
 * A door's check for `Authorization: Bearer <Supabase access token>`: one sign-in to the shared project opens every
 * app's MCP. Build it once per module, so the project's signing keys are fetched once and kept.
 *
 * `getClaims` checks the signature against the project's JWKS (or asks Auth itself for a symmetric key) and the
 * expiry; the issuer, audience and role are checked here, and the person must be on the app's own allow-list, as a
 * key's owner had to be to mint it. Null for anything else. Auth out of reach or a failed allow-list read throws, so a
 * door answers 503 and the client keeps its session.
 *
 * A signed-out session's token still opens the door until it expires: the JWKS check never asks Auth.
 */
export function accessTokenVerifier(
  config: SupabaseConfig,
  isAllowed: (email: string) => Promise<boolean>,
): (token: string) => Promise<SessionUser | null> {
  const issuer = `${config.url.replace(/\/+$/, "")}/auth/v1`;
  const { auth } = createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    ...(config.fetch ? { global: { fetch: config.fetch } } : null),
  });

  return async (token) => {
    if (!JWT_SHAPE.test(token)) return null;
    // `getClaims` returns Auth's refusals and throws only on what it cannot read, which is a bad token too.
    const { data, error } = await auth.getClaims(token).catch(() => ({ data: null, error: null }));
    if (isAuthRetryableFetchError(error)) throw error;
    if (!data) return null;

    const { iss, aud, role } = data.claims;
    const audience = Array.isArray(aud) ? aud : [aud];
    if (iss !== issuer || role !== "authenticated" || !audience.includes("authenticated")) return null;

    const user = userOf(data.claims);
    return user && (await isAllowed(user.email)) ? user : null;
  };
}
