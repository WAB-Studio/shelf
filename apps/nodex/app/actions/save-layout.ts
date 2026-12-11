"use server";

import { sql, type SQL } from "drizzle-orm";

import { positionsSchema, stampPositions, type Positions } from "@/lib/map/positions";
import { withNodexDb } from "@/lib/session";

export type SaveLayoutResult = { ok: true } | { ok: false };

// Keeps only the places of live notes, so the saved map never outgrows the notes.
const live = (positions: SQL) => sql`(
  select coalesce(jsonb_object_agg(p.key, p.value), '{}'::jsonb)
  from jsonb_each(${positions}) p
  where p.key in (select id::text from nodex.notes where deleted_at is null))`;

// Stamps each new place with its live note's folder (`f`): moved to another folder, the note is placed again (savedPlace).
const stamped = (positions: SQL) => sql`(
  select coalesce(jsonb_object_agg(p.key, p.value || jsonb_build_object('f', n.folder)), '{}'::jsonb)
  from jsonb_each(${positions}) p
  join nodex.notes n on n.id::text = p.key and n.deleted_at is null)`;

// RC-103: merges the given places into the person's layout; the policies keep it to their own row.
export async function saveLayout(positions: Positions): Promise<SaveLayoutResult> {
  const parsed = positionsSchema.safeParse(positions);
  if (!parsed.success) return { ok: false };
  const versioned = stampPositions(parsed.data);
  try {
    await withNodexDb((tx) =>
      tx.execute(sql`
        insert into nodex.map_layout (owner_user_id, positions)
        values (auth.uid(), ${stamped(sql`${JSON.stringify(versioned)}::jsonb`)})
        on conflict (owner_user_id)
        do update set positions = ${live(sql`nodex.map_layout.positions || excluded.positions`)}, saved_at = now()
      `),
    );
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
