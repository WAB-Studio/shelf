"use server";

import { sql } from "drizzle-orm";

import { positionsSchema, type Positions } from "@/lib/map/layout";
import { withCerebroDb } from "@/lib/session";

export type SaveLayoutResult = { ok: true } | { ok: false };

// RC-34: merges the given places into the person's layout; the policies keep it to their own row.
export async function saveLayout(positions: Positions): Promise<SaveLayoutResult> {
  const parsed = positionsSchema.safeParse(positions);
  if (!parsed.success) return { ok: false };
  try {
    await withCerebroDb((tx) =>
      tx.execute(sql`
        insert into cerebro.map_layout (owner_user_id, positions)
        values (auth.uid(), ${JSON.stringify(parsed.data)}::jsonb)
        on conflict (owner_user_id)
        do update set positions = cerebro.map_layout.positions || excluded.positions, saved_at = now()
      `),
    );
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
