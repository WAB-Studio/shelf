import { accessTokenVerifier, unavailable } from "@repo/supabase-auth/bearer";
import { withMcpAuth } from "mcp-handler";

import { isEmailAllowed } from "@/lib/auth";
import { supabaseConfig } from "@/lib/env";
import { bearerOf } from "@/lib/key-format";
import { sha256Hex } from "@/lib/hash";
import { keyOwner } from "@/lib/keys";
import { buildHandler, ISSUER, RESOURCE_METADATA_PATH } from "@/lib/mcp/server";
import { requestHost, servedOrigin } from "@/lib/oauth/hosts";

export const runtime = "nodejs";

// The owner each request resolved, read back by `verify`: resolving twice would stamp the key twice.
const resolved = new WeakMap<Request, { owner: string; keyHash?: string }>();

// A Nodex key or an invited person's Supabase access token opens this door (RNC-10), and no cookie is read. An unknown
// and a revoked key answer the same 401. A token carries no key hash, so `read_secret`, whose log names the key, refuses it.
async function verify(request: Request) {
  const caller = resolved.get(request);
  if (!caller) return undefined;
  return { token: "redacted", clientId: caller.owner, scopes: [], extra: { ownerUserId: caller.owner, keyHash: caller.keyHash } };
}

const signedInUser = accessTokenVerifier(supabaseConfig, isEmailAllowed);

const handler = buildHandler();

// The 401 names the metadata of the host the request came on, so a connector typed with either address finds an
// issuer that matches. One door per served origin, built once.
const doors = new Map<string, ReturnType<typeof withMcpAuth>>();

function doorFor(request: Request) {
  const resourceUrl = servedOrigin(requestHost(request), ISSUER);
  let door = doors.get(resourceUrl);
  if (!door) {
    door = withMcpAuth(handler, verify, { required: true, resourceMetadataPath: RESOURCE_METADATA_PATH, resourceUrl });
    doors.set(resourceUrl, door);
  }
  return door;
}

async function handle(request: Request): Promise<Response> {
  const signedIn = await signedInUser(request.headers.get("authorization"));
  if (signedIn === "unavailable") return unavailable();
  if (signedIn) resolved.set(request, { owner: signedIn.id });

  const bearer = bearerOf(request.headers.get("authorization"));
  let owner: string | null = null;
  try {
    owner = bearer ? await keyOwner(bearer) : null;
  } catch {
    // The database did not answer: not a bad key, so not a 401 that would send the client to sign in again.
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (owner && bearer) resolved.set(request, { owner, keyHash: sha256Hex(bearer) });
  const response = await doorFor(request)(request);
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export { handle as GET, handle as POST, handle as DELETE };
