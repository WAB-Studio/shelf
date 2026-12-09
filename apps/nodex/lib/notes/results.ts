// What a note function answers and refuses, as typed results (RC-07 to RC-09), free of the session so a test can read it.
export type Source = "web" | "claude";

export type NoteState = { id: string; version: number; title: string; folder: string; body: string; savedAt: Date; savedFrom: Source };

export type Refusal = "title_taken" | "title_changed" | "body_too_long" | "secret_refused" | "note_not_found" | "note_trashed" | "note_not_in_trash" | "replacement_cycle" | "invalid" | "failed";

export type WriteResult =
  | { ok: true; status: "created" | "saved" | "renamed" | "trashed" | "restored" | "purged" | "appended" | "replaced" | "no_match" | "many_matches"; note: NoteState; changed: number | null }
  // RC-09: the current version, so the person or Claude can read it and decide.
  | { ok: false; reason: "conflict"; current: NoteState }
  // RC-08: the note that holds the title, when the database named it.
  | { ok: false; reason: Refusal; otherId: string | null; detail: string | null };

export type Row = {
  status: string;
  id: string;
  version: number;
  title: string;
  folder: string;
  body: string;
  saved_at: Date | string;
  saved_from: Source;
  changed: number | null;
  other_id: string | null;
};

const REFUSALS: Record<string, Refusal> = {
  title_changed: "title_changed",
  body_too_long: "body_too_long",
  secret_refused: "secret_refused",
  note_not_found: "note_not_found",
  note_trashed: "note_trashed",
  note_not_in_trash: "note_not_in_trash",
  replacement_cycle: "replacement_cycle",
};

const state = (row: Row): NoteState => ({
  id: row.id,
  version: row.version,
  title: row.title,
  folder: row.folder,
  body: row.body,
  savedAt: new Date(row.saved_at),
  savedFrom: row.saved_from,
});

export function answer(row: Row): WriteResult {
  if (row.status === "conflict") return { ok: false, reason: "conflict", current: state(row) };
  if (row.status === "title_taken") return { ok: false, reason: "title_taken", otherId: row.other_id, detail: null };
  return { ok: true, status: row.status as "created", note: state(row), changed: row.changed };
}

export type DbError = { message?: string; code?: string; constraint_name?: string; routine?: string; detail?: string; cause?: unknown };

/** An error and the causes under it: Drizzle wraps the driver's error. */
export function* causes(error: unknown): Generator<DbError> {
  for (let current = error as DbError | undefined; current && typeof current === "object"; current = current.cause as DbError | undefined) yield current;
}

// The refusal codes are the messages the functions raise.
export function refusalOf(error: unknown): WriteResult {
  for (const current of causes(error)) {
    if (current.message && REFUSALS[current.message]) {
      return { ok: false, reason: REFUSALS[current.message], otherId: null, detail: current.detail ?? null };
    }
    // The unique title of a new note or a rename, and the shape checks the schema should already have caught.
    if (current.code === "23505" && current.constraint_name === "notes_owner_title_unique") {
      return { ok: false, reason: "title_taken", otherId: null, detail: null };
    }
    if (current.code === "23514") return { ok: false, reason: current.constraint_name === "notes_body_length" ? "body_too_long" : "invalid", otherId: null, detail: null };
  }
  console.error("note write failed", error);
  return { ok: false, reason: "failed", otherId: null, detail: null };
}

