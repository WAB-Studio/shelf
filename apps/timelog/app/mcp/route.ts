import { accessTokenOf } from "@repo/supabase-auth/bearer";
import { withMcpAuth } from "mcp-handler";

import { resolveAccessToken, resolveKey, type ResolvedPerson } from "@/lib/keys";
import { isKey } from "@/lib/key-format";
import { buildHandler } from "@/lib/mcp/server";

export const runtime = "nodejs";

// The person an access token resolved to before the door, where an outage can still answer 503: inside `verify`,
// mcp-handler turns any throw into a 401.
const signedIn = new WeakMap<Request, ResolvedPerson>();

// A `tl_` key (RT-07) or an invited person's Supabase access token (RT-36) is the way in: no cookie is read, so a
// browser session alone reaches nothing.
async function verify(request: Request, bearer?: string) {
  const session = signedIn.get(request);
  if (session) return { token: "redacted", clientId: "supabase-session", scopes: [], extra: { person: session } };
  if (!bearer || !isKey(bearer)) return undefined;
  const person = await resolveKey(bearer);
  if (person === null) return undefined;

  return { token: "redacted", clientId: "timelog-key", scopes: [], extra: { person } };
}

const door = withMcpAuth(buildHandler(), verify, { required: true });

async function noStore(request: Request): Promise<Response> {
  const accessToken = accessTokenOf(request.headers.get("authorization"));
  if (accessToken) {
    try {
      const person = await resolveAccessToken(accessToken);
      if (person) signedIn.set(request, person);
    } catch {
      return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }
  const response = await door(request);
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");

  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export { noStore as GET, noStore as POST, noStore as DELETE };
