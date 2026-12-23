import "server-only";

import { sql } from "drizzle-orm";

import type { Transaction } from "@/lib/session";
import { SYNC_BATCH, SYNC_DAILY_ROW_CAP, type Cursor, type SyncRow, type Tombstone } from "@/lib/sync/protocol";

// The columns `authenticated` may insert into `lookups`, in the grant's own
// order (apps/wordbook/db/migrations/0000_shallow_hammerhead.sql:74-78).
// `received_at` is never here: no grant reaches it, only the server's own
// clock stamps it — which is why a builder `.insert()` cannot be used
// (apps/homefund/db/insert-row.ts's header: it would name `received_at` too,
// with the keyword `default`, and Postgres checks the privilege on a named
// column even then).
const INSERT_COLUMNS = sql.join(
  [
    "user_id",
    "device_id",
    "local_id",
    "at",
    "text",
    "normalised",
    "kind",
    "outcome",
    "headword",
    "rule",
    "senses",
    "translation",
    "dictionary_ready",
    "origin",
    "record_schema",
    "definition",
    "example_en",
    "example_es",
  ].map((column) => sql.identifier(column)),
  sql`, `,
);

// The batch travels as ONE jsonb parameter, read back through typed columns:
// a `values` list cannot sit behind the quota guard, and a `select` over
// untyped parameters loses the column types an `insert … values` infers.
// `at` goes as an ISO string so its millisecond survives as a `timestamptz`.
function uploadedRows(rows: SyncRow[]): string {
  return JSON.stringify(
    rows.map((row) => ({
      device_id: row.deviceId,
      local_id: row.localId,
      at: new Date(row.at).toISOString(),
      text: row.text,
      normalised: row.normalised,
      kind: row.kind,
      outcome: row.outcome,
      headword: row.headword,
      rule: row.rule,
      senses: row.senses,
      translation: row.translation,
      dictionary_ready: row.dictionaryReady,
      origin: row.origin,
      record_schema: row.recordSchema,
      definition: row.definition ?? null,
      example_en: row.exampleEn ?? null,
      example_es: row.exampleEs ?? null,
    })),
  );
}

// The identities a round names for deletion, one jsonb parameter like the batch.
function namedRows(tombstones: Tombstone[]): string {
  return JSON.stringify(tombstones.map((tombstone) => ({ device_id: tombstone.deviceId, local_id: tombstone.localId })));
}

// A mark as it comes down: `deleted_at` is UTC wall-clock text with no zone
// marker, for the reason `DownloadedRow` gives below.
export type DownloadedTombstone = { device_id: string; local_id: number; deleted_at: string };

export type Upload =
  | { status: "ok"; accepted: number; buried: number; tombstones: DownloadedTombstone[] }
  | { status: "retired" }
  | { status: "quota" };

// Seals `reading.devices` (RL-25) and inserts the device's own batch in one
// statement, after a statement of its own that asks `reading.sync_gate`
// (migration 0009): whether the device is retired and how many rows this
// reader sent today, both read after the per-reader `:sync-quota` lock, which
// `retireDevice` and «vaciar» take too. Read inside the write's own CTE, the
// flag would come from the snapshot taken before the lock was granted, so a
// retirement committed while this upload queued would go unseen. The lock
// holds to the transaction's end, so two uploads cannot both pass the cap;
// the seal and the insert are data-modifying CTEs, so Postgres runs both
// whether or not anything reads them (`docs/TRAPS.md`, "A data-modifying CTE always runs") and both sit
// behind the same guard: a retired device, or a day past the cap, writes and
// seals nothing. A resent, fully-duplicate batch still seals the device.
// `on conflict … do nothing` keeps a retry after a crash from duplicating (RL-24).
// `received_at` is the statement's `now()`: every row of a batch ties on it.
//
// The same statement buries what the round names (RL-99): `buried` deletes the
// caller's rows of those identities, `marked` records each one with the row's
// own `received_at` (0009's `sync_gate` counts a mark by it, so a delete
// never refunds the day's cap), and `written` skips an identity already marked
// or named in this round — CTEs share one snapshot, so a mark written here is
// not yet visible to the insert's own policy, and a row named and sent at once
// would otherwise come back with no mark. Only a row that existed leaves a
// mark: an identity never uploaded has nothing to refuse. The final select
// hands down the marks after `tombstonesSince` (RL-70), in the tuple order the
// cursor compares, so a round stays settle + the gate + 2 round trips.
//
// `cap` is a parameter so `scripts/check-sync.ts` drives this statement with a
// cap of a few rows instead of twenty thousand.
export async function writeUpload(
  tx: Transaction,
  userId: string,
  deviceId: string,
  label: string,
  rows: SyncRow[],
  cap: number = SYNC_DAILY_ROW_CAP,
  tombstones: Tombstone[] = [],
  tombstonesSince: Cursor | null = null,
): Promise<Upload> {
  // Cast from text for the reason `downloadRows` gives: a mark's `deleted_at`
  // ties to the microsecond across one statement, like a batch's `received_at`.
  const markBoundary = tombstonesSince
    ? sql`and (m.deleted_at, m.device_id, m.local_id) > (${tombstonesSince.receivedAt}::text::timestamptz, ${tombstonesSince.deviceId}::uuid, ${tombstonesSince.localId}::integer)`
    : sql``;

  // `today` is a bigint, which the driver hands back as text.
  const [fresh] = await tx.execute<{ today: string; retired: boolean }>(
    sql`select today, retired from reading.sync_gate(${userId}::uuid, ${deviceId}::uuid)`,
  );
  const allowed = !fresh.retired && Number(fresh.today) + rows.length <= cap;

  const [state] = await tx.execute<{
    retired: boolean;
    allowed: boolean;
    accepted: number;
    buried: number;
    tombstones: DownloadedTombstone[];
  }>(sql`
    with gate as (
      select ${fresh.retired}::boolean as retired, ${allowed}::boolean as allowed
    ),
    sealed as (
      insert into reading.devices (user_id, device_id, label)
      select ${userId}, ${deviceId}, ${label} from gate where allowed
      on conflict (user_id, device_id)
        do update set last_seen_at = now(), label = excluded.label where devices.retired_at is null
      returning 1
    ),
    named as (
      select n.device_id, n.local_id
      from jsonb_to_recordset(${namedRows(tombstones)}::text::jsonb) as n(device_id uuid, local_id integer)
    ),
    buried as (
      delete from reading.lookups l
      using named
      where (select allowed from gate)
        and l.user_id = ${userId} and l.device_id = named.device_id and l.local_id = named.local_id
      returning l.device_id, l.local_id, l.received_at
    ),
    marked as (
      insert into reading.lookup_tombstones (user_id, device_id, local_id, received_at)
      select ${userId}, device_id, local_id, received_at from buried
      on conflict do nothing
      returning 1
    ),
    written as (
      insert into reading.lookups (${INSERT_COLUMNS})
      select ${userId}, r.device_id, r.local_id, r."at", r."text", r.normalised, r.kind, r.outcome,
             r.headword, r."rule", r.senses, r.translation, r.dictionary_ready, r.origin, r.record_schema,
             r.definition, r.example_en, r.example_es
      from jsonb_to_recordset(${uploadedRows(rows)}::text::jsonb) as r(
        device_id uuid, local_id integer, "at" timestamptz, "text" text, normalised text, kind text,
        outcome text, headword text, "rule" text, senses integer, translation text,
        dictionary_ready boolean, origin text, record_schema smallint,
        definition text, example_en text, example_es text
      )
      where (select allowed from gate)
        and not exists (
          select 1 from reading.lookup_tombstones k
          where k.user_id = ${userId} and k.device_id = r.device_id and k.local_id = r.local_id
        )
        and not exists (select 1 from named where named.device_id = r.device_id and named.local_id = r.local_id)
      on conflict (user_id, device_id, local_id) do nothing
      returning 1
    )
    select gate.retired, gate.allowed,
      (select count(*) from written)::int as accepted,
      (select count(*) from buried)::int as buried,
      (
        select coalesce(
          json_agg(
            json_build_object(
              'device_id', page.device_id, 'local_id', page.local_id,
              'deleted_at', to_json(timezone('utc', page.deleted_at))
            )
            order by page.deleted_at, page.device_id, page.local_id
          ),
          '[]'::json
        )
        from (
          select m.device_id, m.local_id, m.deleted_at
          from reading.lookup_tombstones m
          where m.user_id = auth.uid() ${markBoundary}
          order by m.deleted_at, m.device_id, m.local_id
          limit ${SYNC_BATCH}
        ) page
      ) as tombstones
    from gate
  `);

  if (state.retired) return { status: "retired" };
  if (!state.allowed) return { status: "quota" };
  return { status: "ok", accepted: state.accepted, buried: state.buried, tombstones: state.tombstones };
}

// `at` and `received_at` travel as UTC wall-clock text with no zone marker,
// not the bare column: `drizzle-orm/postgres-js` registers a transparent
// parser over every timestamp OID (its own `driver.js`), so a raw
// `tx.execute()` — one with no schema column to decode through — hands back
// Postgres's own text output (`DateStyle`-dependent) instead of a `Date`.
// `timezone('utc', …)` pins the zone regardless of the session's own setting;
// `to_json` on the result is then a plain "YYYY-MM-DDTHH:MI:SS.ffffff", which
// this file appends its own literal "Z" to — never `new Date(...).toISOString()`,
// which would round the stored microseconds down to milliseconds and make
// `received_at > cursor` true again for the very row the cursor named
// (RL-24's "never download the same row twice").
export type DownloadedRow = {
  device_id: string;
  local_id: number;
  at: string;
  text: string;
  normalised: SyncRow["normalised"];
  kind: SyncRow["kind"];
  outcome: SyncRow["outcome"];
  headword: string | null;
  rule: string | null;
  senses: number;
  translation: string | null;
  dictionary_ready: boolean;
  origin: SyncRow["origin"];
  record_schema: number;
  definition: string | null;
  example_en: string | null;
  example_es: string | null;
  received_at: string;
};

// Downloads what other devices copied since `since`, ordered by the same
// tuple the comparison names, so the last row's own clock and identity are
// the next cursor to send back (RL-22). No cursor at all — a first-ever sync
// — filters on `user_id` alone: there is no sentinel value less than every
// real `received_at` to bind instead, and none is needed.
//
// `excludeDeviceId` is the calling device's own id, filtered out here rather
// than left for the client to notice: the client's own dedupe keys on
// `[device, deviceSeq]` in IndexedDB, and a row this device just uploaded
// comes back with `device` set (a local row is stored with `device: null`,
// `lib/log/merge.ts`), so it never collides with itself there — it lands as
// a second, foreign-looking copy of a search the reader already made. A
// filter on the query is the only place this is actually excluded.
export async function downloadRows(
  tx: Transaction,
  cursor: Cursor | null,
  excludeDeviceId: string,
): Promise<DownloadedRow[]> {
  // Never `${cursor.receivedAt}::timestamptz` alone: Postgres would then
  // describe that parameter as `timestamptz` (OID 1184), and postgres.js
  // serializes a bound value for that OID through `new Date(x).toISOString()`
  // — dropping the stored microseconds, so the cursor lands on the wrong side
  // of the very row it named and a tied upload batch either replays forever
  // or is silently dropped at the boundary (RL-24).
  // Casting from text keeps the parameter's own OID at `text` (25): the value
  // crosses the wire unchanged, and Postgres parses it back server-side.
  const boundary = cursor
    ? sql`(received_at, device_id, local_id) > (${cursor.receivedAt}::text::timestamptz, ${cursor.deviceId}::uuid, ${cursor.localId}::integer)`
    : sql`true`;

  // A filter, not a paging boundary: the tuple comparison and the order by
  // below are untouched, so a page still resumes from the last row it named.
  // Fewer rows now qualify per page — a device with rows of its own gets a
  // smaller page than before, never a skipped one.
  const notOwn = sql`and device_id <> ${excludeDeviceId}::uuid`;

  return tx.execute<DownloadedRow>(sql`
    select device_id, local_id, to_json(timezone('utc', "at")) as "at", text, normalised,
           kind, outcome, headword, rule, senses, translation, dictionary_ready, origin,
           record_schema, definition, example_en, example_es, to_json(timezone('utc', received_at)) as received_at
    from reading.lookups
    where user_id = auth.uid() and ${boundary} ${notOwn}
    -- Table-qualified: the output column of the same name is the to_json
    -- alias above, and json carries no ordering operator (42883) on its own.
    -- The full tuple, in the comparison's own order: received_at alone ties
    -- within a batch, and a tie resumes wrong without its tiebreakers ordered too.
    order by reading.lookups.received_at asc, reading.lookups.device_id asc, reading.lookups.local_id asc
    limit ${SYNC_BATCH}
  `);
}
