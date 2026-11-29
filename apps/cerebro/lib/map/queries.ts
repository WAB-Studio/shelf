import "server-only";

import { sql } from "drizzle-orm";

import { withCerebroDb } from "@/lib/session";
import type { NoteRow } from "./graph";
import { savedPointSchema, type Positions } from "./layout";

// The lead is cut here, never the whole body (RC-36): about 200 characters.
const LEAD_LENGTH = 200;

type Read = { notes: { id: string; title: string; folder: string; link_targets: string[]; lead: string; saved_at: string; saved_from: string }[]; positions: unknown };

/** The live notes and the person's saved layout, in one statement. */
export async function readMap(): Promise<{ rows: NoteRow[]; positions: Positions }> {
  const [read] = await withCerebroDb(
    (tx) =>
      tx.execute(sql`
        select
          coalesce(
            (select jsonb_agg(jsonb_build_object(
              'id', n.id, 'title', n.title, 'folder', n.folder, 'link_targets', n.link_targets,
              'lead', left(n.body, ${LEAD_LENGTH}), 'saved_at', n.saved_at, 'saved_from', n.saved_from))
             from cerebro.notes n where n.deleted_at is null),
            '[]'::jsonb) as notes,
          (select positions from cerebro.map_layout) as positions
      `) as unknown as Promise<Read[]>,
  );
  const raw = (read?.positions ?? {}) as Record<string, unknown>;
  const positions: Positions = {};
  // Only a live note's place saved by the current layout survives (older ones are laid out again); the map may hold notes since deleted.
  for (const note of read?.notes ?? []) {
    const point = savedPointSchema.safeParse(raw[note.id]);
    if (point.success) positions[note.id] = { x: point.data.x, y: point.data.y };
  }
  return {
    rows: (read?.notes ?? []).map((note) => ({
      id: note.id,
      title: note.title,
      folder: note.folder,
      linkTargets: note.link_targets,
      lead: note.lead,
      savedAt: note.saved_at,
      savedFrom: note.saved_from,
    })),
    positions,
  };
}
