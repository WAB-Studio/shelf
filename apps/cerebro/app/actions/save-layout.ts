"use server";

import { sql, type SQL } from "drizzle-orm";

import { LAYOUT_VERSION, positionsSchema, type Positions } from "@/lib/map/layout";
import { withCerebroDb } from "@/lib/session";

export type SaveLayoutResult = { ok: true } | { ok: false };

// Keeps only the places of live notes, so the saved map never outgrows the notes.
const live = (positions: SQL) => sql`(
  select coalesce(jsonb_object_agg(p.key, p.value), '{}'::jsonb)
  from jsonb_each(${positions}) p
  where p.key in (select id::text from cerebro.notes where deleted_at is null))`;

// RC-34: merges the given places into the person's layout; the policies keep it to their own row.
export async function saveLayout(positions: Positions): Promise<SaveLayoutResult> {
  const parsed = positionsSchema.safeParse(positions);
  if (!parsed.success) return { ok: false };
  // Each place carries the layout version, so a later algorithm can tell what it may keep.
  const stamped = Object.fromEntries(Object.entries(parsed.data).map(([id, at]) => [id, { ...at, v: LAYOUT_VERSION }]));
  try {
    await withCerebroDb((tx) =>
      tx.execute(sql`
        insert into cerebro.map_layout (owner_user_id, positions)
        values (auth.uid(), ${live(sql`${JSON.stringify(stamped)}::jsonb`)})
        on conflict (owner_user_id)
        do update set positions = ${live(sql`cerebro.map_layout.positions || excluded.positions`)}, saved_at = now()
      `),
    );
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
