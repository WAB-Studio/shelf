import type { AccessTokenCaller } from "@repo/supabase-auth/bearer";

import type { WriteResult } from "./results";
import { idSchema } from "./schema";

// RC-08, RC-105: the person's own REST door to «Papelera», for Nexus Desktop. Free of the session, so a test can read it.

export type Reply = { status: 200 | 400 | 401 | 404 | 409 | 500 | 503; body: Record<string, unknown> };

/**
 * Who opens the door: only an invited person's Supabase access token. A Nodex key (`ndk_…`, what Claude holds) is not a
 * token, so it answers 401 before any database call, and Claude still cannot delete (RC-38).
 */
export async function doorCaller(authorization: string | null, verify: (authorization: string | null) => Promise<AccessTokenCaller>): Promise<{ userId: string } | Reply> {
  const caller = await verify(authorization);
  if (caller === "unavailable") return { status: 503, body: { error: "unavailable" } };
  if (!caller) return { status: 401, body: { error: "token" } };
  return { userId: caller.id };
}

export const badId = (id: string): Reply | null => (idSchema.safeParse(id).success ? null : { status: 400, body: { error: "id" } });

/**
 * A trash answered. `note_not_found` is also what the database says for a note already in «Papelera», so the title read
 * from there tells the retry (200, `already: true`) from a note that is gone or not the caller's (404).
 */
export function trashReply(result: WriteResult, id: string, alreadyTitle: string | null): Reply {
  if (result.ok) return { status: 200, body: { status: "trashed", id, title: result.note.title, already: false } };
  if (result.reason !== "note_not_found") return { status: 500, body: { error: "server" } };
  return alreadyTitle === null ? { status: 404, body: { error: "note_not_found" } } : { status: 200, body: { status: "trashed", id, title: alreadyTitle, already: true } };
}

/**
 * A restore answered. The database restores a note that is already back as a success, so a retry is harmless; a title
 * taken meanwhile is 409 with the note that holds it (RC-08).
 */
export function restoreReply(result: WriteResult, id: string): Reply {
  if (result.ok) return { status: 200, body: { status: "restored", id, title: result.note.title } };
  if (result.reason === "title_taken") return { status: 409, body: { error: "title_taken", otherId: result.otherId } };
  if (result.reason === "note_not_found") return { status: 404, body: { error: "note_not_found" } };
  return { status: 500, body: { error: "server" } };
}
