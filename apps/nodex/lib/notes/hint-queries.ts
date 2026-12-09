import "server-only";

import { sql } from "drizzle-orm";

import { withNodexDb } from "@/lib/session";
import { idSchema } from "./schema";

export type Hint = { id: string; title: string; folder: string };

// RC-55: the notes that look like the same topic as this one and are still unanswered; the trigger computed them at the save.
export async function readHints(id: string): Promise<Hint[]> {
  if (!idSchema.safeParse(id).success) return [];
  return withNodexDb((tx) => tx.execute<Hint>(sql`select h.id, h.title, h.folder from nodex.open_hints(${id}) h`).then((rows) => [...rows]));
}
