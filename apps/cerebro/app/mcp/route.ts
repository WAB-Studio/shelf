import { withMcpAuth } from "mcp-handler";

import { keyOwner } from "@/lib/keys";
import { buildHandler, ISSUER, RESOURCE_METADATA_PATH } from "@/lib/mcp/server";
import { requestHost, servedOrigin } from "@/lib/oauth/hosts";

export const runtime = "nodejs";

const BEARER = /^Bearer\s+(.+)$/i;

// The owner each request resolved, read back by `verify`: resolving twice would stamp the key twice.
const resolved = new WeakMap<Request, string>();

// Only a Cerebro key opens this door (RNC-07), and no cookie is read. An unknown and a revoked key answer the same 401.
async function verify(request: Request) {
  const owner = resolved.get(request);
  if (!owner) return undefined;
  return { token: "redacted", clientId: owner, scopes: [], extra: { ownerUserId: owner } };
}

const handler = buildHandler();

// The 401 names the metadata of the host the request came on, so a connector typed with either address finds an issuer that matches.
function doorFor(request: Request) {
  return withMcpAuth(handler, verify, {
    required: true,
    resourceMetadataPath: RESOURCE_METADATA_PATH,
    resourceUrl: servedOrigin(requestHost(request), ISSUER),
  });
}

async function handle(request: Request): Promise<Response> {
  const bearer = request.headers.get("authorization")?.match(BEARER)?.[1]?.trim();
  let owner: string | null = null;
  try {
    owner = bearer ? await keyOwner(bearer) : null;
  } catch {
    // The database did not answer: not a bad key, so not a 401 that would send the client to sign in again.
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (owner) resolved.set(request, owner);
  const response = await doorFor(request)(request);
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export { handle as GET, handle as POST, handle as DELETE };
