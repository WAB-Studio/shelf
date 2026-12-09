import { accessTokenVerifier, unavailable } from "@repo/supabase-auth/bearer";
import { withMcpAuth } from "mcp-handler";

import { isEmailAllowed } from "@/lib/auth/allowlist";
import { buildHandler } from "@/lib/mcp/server";
import { supabaseConfig } from "@/lib/session";

export const runtime = "nodejs";

const signedInReader = accessTokenVerifier(supabaseConfig, isEmailAllowed);

// The reader a token resolved to before the door, where an outage can still answer 503: inside `verify`,
// mcp-handler turns any throw into a 401.
const resolved = new WeakMap<Request, string>();

// RL-100: an invited reader's Supabase access token is the only way in. No cookie is read, so a browser session
// alone reaches nothing, and WordBook has no key of its own to accept.
async function verify(request: Request) {
  const readerId = resolved.get(request);
  if (!readerId) return undefined;
  return { token: "redacted", clientId: "supabase-session", scopes: [], extra: { readerId } };
}

const door = withMcpAuth(buildHandler(), verify, { required: true });

async function handle(request: Request): Promise<Response> {
  const reader = await signedInReader(request.headers.get("authorization"));
  if (reader === "unavailable") return unavailable();
  if (reader) resolved.set(request, reader.id);
  const response = await door(request);
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export { handle as GET, handle as POST, handle as DELETE };
