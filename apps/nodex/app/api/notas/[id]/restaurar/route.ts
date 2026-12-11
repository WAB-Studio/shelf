import { revalidatePath } from "next/cache";
import { accessTokenVerifier } from "@repo/supabase-auth/bearer";

import { isEmailAllowed } from "@/lib/auth";
import { supabaseConfig } from "@/lib/env";
import { badId, doorCaller, restoreReply, type Reply } from "@/lib/notes/trash-reply";
import { restoreNote } from "@/lib/notes/write";
import { actAsKeyOwner } from "@/lib/session";

export const runtime = "nodejs";

const signedInUser = accessTokenVerifier(supabaseConfig, isEmailAllowed);

const json = ({ status, body }: Reply) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// RC-08, RC-105: Nexus's «Restaurar» brings one of the person's notes back from «Papelera» under its title. No CORS: Nexus
// calls from Rust, and a page on another origin cannot send the token.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const caller = await doorCaller(request.headers.get("authorization"), signedInUser);
  if ("status" in caller) return json(caller);
  const { id } = await params;
  const refused = badId(id);
  if (refused) return json(refused);
  try {
    const reply = restoreReply(await actAsKeyOwner(caller.userId, () => restoreNote(id)), id);
    if (reply.status === 200) revalidatePath("/", "layout");
    return json(reply);
  } catch (error) {
    console.error("restore door failed:", error instanceof Error ? error.name : "unknown");
    return json({ status: 500, body: { error: "server" } });
  }
}
