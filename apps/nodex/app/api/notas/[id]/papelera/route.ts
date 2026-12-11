import { revalidatePath } from "next/cache";
import { accessTokenVerifier } from "@repo/supabase-auth/bearer";

import { isEmailAllowed } from "@/lib/auth";
import { supabaseConfig } from "@/lib/env";
import { readTrashedTitle } from "@/lib/notes/note-queries";
import { badId, doorCaller, trashReply, type Reply } from "@/lib/notes/trash-reply";
import { trashNote } from "@/lib/notes/write";
import { actAsKeyOwner } from "@/lib/session";

export const runtime = "nodejs";

const signedInUser = accessTokenVerifier(supabaseConfig, isEmailAllowed);

const json = ({ status, body }: Reply) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// RC-08, RC-105: Nexus's «Quitar de Nodex» moves one of the person's notes to «Papelera», never purges it. No CORS: Nexus
// calls from Rust, and a page on another origin cannot send the token.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const caller = await doorCaller(request.headers.get("authorization"), signedInUser);
  if ("status" in caller) return json(caller);
  const { id } = await params;
  const refused = badId(id);
  if (refused) return json(refused);
  try {
    const reply = await actAsKeyOwner(caller.userId, async () => {
      const result = await trashNote(id);
      return trashReply(result, id, result.ok ? null : await readTrashedTitle(id));
    });
    if (reply.status === 200) revalidatePath("/", "layout");
    return json(reply);
  } catch (error) {
    console.error("trash door failed:", error instanceof Error ? error.name : "unknown");
    return json({ status: 500, body: { error: "server" } });
  }
}
