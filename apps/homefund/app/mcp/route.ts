import { accessTokenOf, accessTokenVerifier } from "@repo/supabase-auth/bearer";
import { withMcpAuth } from "mcp-handler";

import { isEmailAllowed } from "@/db/queries/allowlist";
import { resolveWebhookCredential } from "@/db/queries/webhook-credentials";
import { env } from "@/lib/env";
import { buildHandler, ISSUER, RESOURCE_METADATA_PATH } from "@/lib/mcp/server";
import { requestHost, servedOrigin } from "@/lib/oauth/hosts";

export const runtime = "nodejs";

const BEARER = /^Bearer\s+(.+)$/i;

// Who each request resolved to, read back by `verify`: resolving twice would count twice against the key's
// per-minute window.
const resolved = new WeakMap<Request, { clientId: string; ownerUserId: string }>();

// A key minted for Claude (RF-144) or an invited person's Supabase access token opens this door: a webhook key
// never does, and no cookie is read. An unknown and a revoked key answer the same 401, so a key's state never leaks.
async function verify(request: Request) {
  const caller = resolved.get(request);
  if (!caller) return undefined;
  return { token: "redacted", clientId: caller.clientId, scopes: [], extra: { ownerUserId: caller.ownerUserId } };
}

const signedInUser = accessTokenVerifier(
  { url: env.NEXT_PUBLIC_SUPABASE_URL, publishableKey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
  isEmailAllowed,
);

const handler = buildHandler();

// The 401 names the metadata of the host the request came on (when this app serves it), so a connector typed
// with either address discovers an issuer that matches the address it knows.
function doorFor(request: Request) {
  return withMcpAuth(handler, verify, {
    required: true,
    resourceMetadataPath: RESOURCE_METADATA_PATH,
    resourceUrl: servedOrigin(requestHost(request), ISSUER),
  });
}

async function handle(request: Request): Promise<Response> {
  const accessToken = accessTokenOf(request.headers.get("authorization"));
  if (accessToken) {
    let user;
    try {
      user = await signedInUser(accessToken);
    } catch {
      // Auth or the allow-list did not answer: not a bad token, so not a 401 that would send the client to sign in again.
      return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
    if (user) resolved.set(request, { clientId: "supabase-session", ownerUserId: user.id });
  } else {
    // claude.ai keeps `Authorization` for its own OAuth and drops a custom one, so a connector there
    // carries the key in `X-API-Key`.
    const bearer =
      request.headers.get("authorization")?.match(BEARER)?.[1]?.trim() ||
      request.headers.get("x-api-key")?.trim();
    const credential = bearer ? await resolveWebhookCredential(bearer, "mcp") : null;
    // A live key over its window is not a bad key: 429 tells the client to wait, not to sign in again.
    if (credential?.throttled) {
      return Response.json({ error: "rate_limited" }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
    }
    if (credential) resolved.set(request, { clientId: credential.credentialId, ownerUserId: credential.ownerUserId });
  }
  const response = await doorFor(request)(request);
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export { handle as GET, handle as POST, handle as DELETE };
