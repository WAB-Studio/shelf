// Drives Nodex's tables, policies and functions on the local stack (RC-01 to RC-12, RC-51, RC-16, RC-26, RNC-01,
// RNC-02): every claim here is a statement run, never read off the migration.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { claimCommand, saveCommand, type Exec } from "@repo/mcp-commands";
import { withSettledTransaction } from "@repo/supabase-auth/settled-transaction";

import { SEARCH_LIMIT } from "../lib/notes/params";
import { chooseReview, isStateTitle, type ReviewItem } from "../lib/notes/review";
import { changesSql, hintsSql, pendingSql, replacedSql, statesSql, type ChangeRow, type HintRow, type PendingRow, type ReplacedRow, type StateRow } from "../lib/notes/review-sql";
import { facetsSql, narrowing, searchSelect } from "../lib/notes/sql";

// Four: the concurrency probes hold two transactions open at once.
const db = postgres(process.env.DATABASE_URL!, { prepare: false, max: 4, onnotice: () => {} });
const orm = drizzle(db);
type Tx = Parameters<Parameters<typeof orm.transaction>[0]>[0];

type Person = { id: string };
type Result = {
  status: string;
  id: string;
  version: number;
  title: string;
  folder: string;
  body: string;
  saved_at: Date | string;
  saved_from: string;
  changed: number | null;
  other_id: string | null;
};
let ana: Person;
let beto: Person;
const clients: string[] = [];
const sources: string[] = [];
const readers: string[] = [];

async function person(): Promise<Person> {
  const id = randomUUID();
  await db`insert into auth.users (id, email, aud, role) values (${id}, ${`${id}@example.invalid`}, 'authenticated', 'authenticated')`;
  return { id };
}

// As `authenticated` with `who`'s claims, through the very settle the app's session uses.
function asPerson<T>(who: Person, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const claims = { sub: who.id, role: "authenticated", aud: "authenticated" };
  return withSettledTransaction<Tx, T>(
    { claims },
    "check-db",
    "nodex, public",
    (cb) => orm.transaction(cb),
    (tx, statement) => tx.execute(statement),
    fn,
  );
}

// drizzle wraps the driver's error; the refusal is its cause.
type Cause = { message?: string; detail?: string; constraint_name?: string; code?: string };
const causeOf = (error: unknown): Cause => (error as { cause?: Cause }).cause ?? {};
const denied = (error: unknown) => /permission denied/.test(String(causeOf(error).message));
const refusedWith = (message: string) => (error: unknown) => causeOf(error).message === message;

type Save = { id?: string | null; base?: number | null; title: string; folder?: string; body?: string; from?: string };
// The first row a statement answers, as the person.
const call = <T extends Record<string, unknown> = Result>(who: Person, statement: ReturnType<typeof sql>) =>
  asPerson(who, (tx) => tx.execute<T>(statement).then((rows) => rows[0]));

const save = (who: Person, o: Save) =>
  call(
    who,
    sql`select * from nodex.save_note(${o.id ?? null}::uuid, ${o.base ?? null}::integer, ${o.title}, ${o.folder ?? ""}, ${o.body ?? ""}, ${o.from ?? "web"})`,
  );

const append = (who: Person, title: string, line: string, folder = "") =>
  call(who, sql`select * from nodex.append_to_note(${title}, ${line}, 'claude', ${folder})`);

const notesOf = (who: Person) =>
  asPerson(who, (tx) =>
    tx.execute<{ id: string; title: string }>(sql`select id, title from nodex.notes where deleted_at is null order by title`).then((rows) => [...rows]),
  );

const versionsOf = (who: Person, id: string) =>
  asPerson(who, (tx) =>
    tx
      .execute<{ version: number; title: string; body: string; saved_from: string }>(
        sql`select version, title, body, saved_from from nodex.note_versions where note_id = ${id} order by version`,
      )
      .then((rows) => [...rows]),
  );

const rowOf = (who: Person, id: string) =>
  call<{ title: string; body: string; version: number; link_targets: string[]; tags: string[]; deleted_at: Date | null }>(
    who,
    sql`select title, body, version, link_targets, tags, deleted_at from nodex.notes where id = ${id}`,
  );

before(async () => {
  ana = await person();
  beto = await person();
});

after(async () => {
  await db`delete from auth.users where id in ${db([ana.id, beto.id, ...readers])}`;
  if (clients.length) await db`delete from nodex.oauth_clients where id in ${db(clients)}`;
  if (sources.length) await db`delete from nodex.oauth_calls where source in ${db(sources)}`;
  await db.end();
});

test("a person reads none of another's notes and writes none of them (RNC-01)", async () => {
  const mine = await save(ana, { title: "Solo mía", body: "privada" });
  assert.deepEqual((await notesOf(beto)).map((n) => n.title), []);
  assert.deepEqual((await notesOf(ana)).map((n) => n.id), [mine.id]);

  await assert.rejects(save(beto, { id: mine.id, base: 1, title: "Mía ahora", body: "robada" }), refusedWith("note_not_found"));
  await assert.rejects(call(beto, sql`select * from nodex.trash_note(${mine.id})`), refusedWith("note_not_found"));
  await assert.rejects(call(beto, sql`select * from nodex.replace_once(${mine.id}, 'privada', 'robada', 'web')`), refusedWith("note_not_found"));
  await assert.rejects(call(beto, sql`select * from nodex.rename_note(${mine.id}, 1, 'Mía ahora')`), refusedWith("note_not_found"));
  assert.equal((await rowOf(ana, mine.id)).body, "privada");

  // Same title in another person's vault is another note, not a collision.
  const his = await save(beto, { title: "Solo mía", body: "de Beto" });
  assert.notEqual(his.id, mine.id);
  assert.equal((await versionsOf(beto, mine.id)).length, 0);
});

test("no API role writes a table: every write goes through a function (RNC-01)", async () => {
  const note = await save(ana, { title: "Cerrada", body: "x" });
  for (const statement of [
    sql`insert into nodex.notes (owner_user_id, title, saved_from) values (${ana.id}, 'forjada', 'web')`,
    sql`update nodex.notes set body = 'forjado'`,
    sql`delete from nodex.notes`,
    sql`insert into nodex.note_versions (note_id, version, owner_user_id, title, folder, body, saved_at, saved_from) values (${note.id}, 9, ${ana.id}, 't', '', '', now(), 'web')`,
    sql`delete from nodex.note_versions`,
    sql`update nodex.keys set revoked_at = now()`,
    sql`select hash from nodex.keys`,
    sql`select email from nodex.allowed_emails`,
    sql`select * from nodex.oauth_clients`,
    sql`select * from nodex.oauth_codes`,
    sql`select * from nodex.oauth_calls`,
    sql`insert into nodex.replacements (owner_user_id, note_id, replaces_id) values (${ana.id}, ${note.id}, ${note.id})`,
    sql`update nodex.topic_hints set dismissed_at = now()`,
    sql`select private.nodex_key_owner('x')`,
    sql`select private.nodex_email_allowed('a@b.c')`,
    sql`select * from private.nodex_key_caller('x')`,
  ]) {
    await assert.rejects(asPerson(ana, (tx) => tx.execute(statement)), denied);
  }
  assert.equal((await rowOf(ana, note.id)).body, "x");
});

test("an address added once is on every app's list, and gone from all when removed (RC-27)", async () => {
  // The local stack migrates every app, so the four names and the shared table are all here.
  const email = `one-list-${randomUUID().slice(0, 8)}@example.invalid`;
  const lists = ["access", "finances", "nodex", "timelog", "reading"];
  const listedIn = async () => {
    const found: string[] = [];
    for (const schema of lists) {
      const [row] = await db.unsafe(`select exists (select 1 from ${schema}.allowed_emails where email = $1) as listed`, [email]);
      if (row.listed) found.push(schema);
    }
    return found;
  };
  await db`insert into timelog.allowed_emails (email) values (${email})`;
  try {
    assert.deepEqual(await listedIn(), lists);
  } finally {
    await db`delete from nodex.allowed_emails where email = ${email}`;
  }
  assert.deepEqual(await listedIn(), []);
});

test("anon reaches no table and no function of the app (RNC-01)", async () => {
  for (const table of ["allowed_emails", "notes", "note_versions", "map_layout", "keys", "oauth_clients", "oauth_codes", "oauth_calls", "secrets", "secret_reveals", "vault", "replacements", "topic_hints"]) {
    await assert.rejects(
      db.begin(async (tx) => {
        await tx`set local role anon`;
        await tx.unsafe(`select 1 from nodex.${table} limit 1`);
      }),
      /permission denied/,
      table,
    );
  }
  await assert.rejects(
    db.begin(async (tx) => {
      await tx`set local role anon`;
      await tx`select * from nodex.save_note(null, null, 'anon', '', '', 'web')`;
    }),
    /permission denied/,
  );
});

test("a save names its base: a stale one is a conflict that answers the current version and writes nothing (RC-09)", async () => {
  const first = await save(ana, { title: "Conflicto", body: "uno" });
  assert.deepEqual([first.status, first.version], ["created", 1]);
  const second = await save(ana, { id: first.id, base: 1, title: "Conflicto", body: "dos", from: "claude" });
  assert.deepEqual([second.status, second.version], ["saved", 2]);

  const stale = await save(ana, { id: first.id, base: 1, title: "Conflicto", body: "tres" });
  assert.equal(stale.status, "conflict");
  assert.deepEqual([stale.version, stale.body, stale.saved_from], [2, "dos", "claude"]);
  assert.ok(!Number.isNaN(Date.parse(String(stale.saved_at))), "answers when it was saved");
  const row = await rowOf(ana, first.id);
  assert.deepEqual([row.body, row.version], ["dos", 2]);

  await assert.rejects(save(ana, { id: first.id, base: 2, title: "Otro nombre", body: "dos" }), refusedWith("title_changed"));
  assert.equal((await rowOf(ana, first.id)).title, "Conflicto", "a rename goes through rename_note");
  await assert.rejects(save(ana, { id: first.id, base: null, title: "Conflicto", body: "x" }), refusedWith("base_version_required"));
});

test("a save whose title differs in case alone succeeds and keeps the stored title (RC-09)", async () => {
  const first = await save(ana, { title: "Mayúsculas Ok", body: "uno" });
  const second = await save(ana, { id: first.id, base: 1, title: "mayúsculas ok", body: "dos", from: "claude" });
  assert.deepEqual([second.status, second.version, second.title], ["saved", 2, "Mayúsculas Ok"]);
  assert.equal((await rowOf(ana, first.id)).title, "Mayúsculas Ok");
});

test("every save keeps the version it replaced, with where it came from (RC-07)", async () => {
  const note = await save(ana, { title: "Historia", folder: "Equipos", body: "v1", from: "web" });
  await save(ana, { id: note.id, base: 1, title: "Historia", folder: "Equipos/Sub", body: "v2", from: "claude" });
  await save(ana, { id: note.id, base: 2, title: "Historia", folder: "Equipos/Sub", body: "v3", from: "web" });

  const history = await versionsOf(ana, note.id);
  assert.deepEqual(
    history.map((v) => [v.version, v.body, v.saved_from]),
    [
      [1, "v1", "web"],
      [2, "v2", "claude"],
    ],
  );
  assert.equal((await rowOf(ana, note.id)).version, 3);

  // Restoring v1 is a save of its text as a new version.
  const restored = await save(ana, { id: note.id, base: 3, title: history[0].title, folder: "Equipos", body: history[0].body });
  assert.deepEqual([restored.version, restored.body], [4, "v1"]);
  assert.equal((await versionsOf(ana, note.id)).length, 3);
});

test("a save that changes neither body nor folder writes nothing and keeps where the note came from (RC-81)", async () => {
  const note = await save(ana, { title: "Quieta", folder: "Equipos", body: "igual", from: "claude" });
  const again = await save(ana, { id: note.id, base: 1, title: "Quieta", folder: "Equipos", body: "igual", from: "web" });
  assert.deepEqual([again.status, again.version, again.saved_from], ["saved", 1, "claude"]);
  assert.equal((await versionsOf(ana, note.id)).length, 0);
  const moved = await save(ana, { id: note.id, base: 1, title: "Quieta", folder: "Equipos/Sub", body: "igual", from: "web" });
  assert.deepEqual([moved.version, moved.saved_from], [2, "web"]);
});

const tick = (who: Person, id: string, base: number, body: string, from = "web") => call(who, sql`select * from nodex.tick_note(${id}::uuid, ${base}::integer, ${body}, ${from})`);

test("ticks under a minute apart by the same source fold into one version; another source or an older version does not (RC-82)", async () => {
  const note = await save(ana, { title: "Tareas", body: "- [ ] a\n- [ ] b\n- [ ] c", from: "web" });
  const first = await tick(ana, note.id, 1, "- [x] a\n- [ ] b\n- [ ] c");
  const second = await tick(ana, note.id, first.version, "- [x] a\n- [x] b\n- [ ] c");
  assert.deepEqual([first.version, second.version, second.body], [1, 1, "- [x] a\n- [x] b\n- [ ] c"]);
  assert.equal((await versionsOf(ana, note.id)).length, 0);

  // Claude's tick is another source: it numbers a version and keeps the one it replaced.
  const claude = await tick(ana, note.id, 1, "- [x] a\n- [x] b\n- [x] c", "claude");
  assert.equal(claude.version, 2);
  assert.deepEqual((await versionsOf(ana, note.id)).map((v) => v.version), [1]);

  // A version older than a minute is not folded into.
  await db.begin(async (tx) => {
    // Triggers off for this transaction: the clock moves, the version does not.
    await tx`set local session_replication_role = replica`;
    await tx`update nodex.notes set saved_at = now() - interval '2 minutes' where id = ${note.id}`;
  });
  const late = await tick(ana, note.id, 2, "- [ ] a\n- [x] b\n- [x] c", "claude");
  assert.equal(late.version, 3);

  // A stale base is a conflict.
  assert.equal((await tick(ana, note.id, 1, "x")).status, "conflict");
});

test("a body over 100 000 characters is refused with how much it exceeds, and a bad source is refused (RC-02)", async () => {
  const over = (await save(ana, { title: "Justa", body: "a".repeat(100_000) })).body.length;
  assert.equal(over, 100_000);
  await assert.rejects(save(ana, { title: "Larga", body: "a".repeat(100_007) }), (error) => {
    return causeOf(error).message === "body_too_long" && causeOf(error).detail === "exceeds by 7 characters";
  });
  await assert.rejects(save(ana, { title: "Fuente", body: "x", from: "phone" }), refusedWith("invalid_source"));
  assert.equal((await notesOf(ana)).some((n) => n.title === "Larga"), false);
});

test("a title or folder no file can carry is refused by the table itself (RC-01)", async () => {
  for (const title of ["a/b", "a\\b", "a:b", "a*b", "a?b", 'a"b', "a<b", "a>b", "a|b", "a#b", "a^b", "a[b", "a]b", ".oculta", "", "x".repeat(121), " espacio"]) {
    await assert.rejects(save(ana, { title }), (error) => /notes_title_shape/.test(String(causeOf(error).message)), JSON.stringify(title));
  }
  for (const folder of ["a/b/c/d", "/a", "a/", "a//b", ".a", "a/.b", "a#b", "a\\b"]) {
    await assert.rejects(save(ana, { title: "Carpeta mala", folder }), (error) => /notes_folder_shape/.test(String(causeOf(error).message)), folder);
  }
  const ok = await save(ana, { title: "Café con  doble espacio", folder: "Compras/Teclado/Mecánico" });
  assert.equal(ok.folder, "Compras/Teclado/Mecánico");
  assert.equal((await save(ana, { title: "x".repeat(120) })).title.length, 120);
});

test("a title, a folder and a body are stored in NFC, so two spellings of «Café» are one title (RC-01)", async () => {
  const nfd = "Cafe\u0301 solo";
  const nfc = "Caf\u00e9 solo";
  const first = await save(ana, { title: nfd, folder: "Meca\u0301nico", body: "cancio\u0301n [[Cafe\u0301 otro]]" });
  const row = await rowOf(ana, first.id);
  assert.deepEqual([row.title, row.body], [nfc, "canci\u00f3n [[Caf\u00e9 otro]]"]);
  assert.equal(first.folder, "Mec\u00e1nico");
  assert.deepEqual(row.link_targets, ["Caf\u00e9 otro"]);

  await assert.rejects(save(ana, { title: nfc }), (error) => causeOf(error).constraint_name === "notes_owner_title_unique");
  const again = await save(ana, { id: first.id, base: 1, title: nfd, body: "igual" });
  assert.equal(again.status, "saved", "the same title spelt the other way is not a title change");
  const appended = await append(ana, nfd, "- 09:00 e\u0301");
  assert.deepEqual([appended.status, appended.id, appended.body], ["appended", first.id, "igual\n- 09:00 \u00e9"]);
  assert.equal((await call(ana, sql`select * from nodex.replace_once(${first.id}, ${"- 09:00 e\u0301"}, 'x', 'web')`)).status, "replaced");
});

test("a name Windows reserves, and a folder name it would trim, is refused by the table itself (RC-01)", async () => {
  for (const title of ["CON", "con", "Nul.txt", "COM1", "lpt9.md", "aux.x.y", "Prn"]) {
    await assert.rejects(save(ana, { title }), (error) => causeOf(error).constraint_name === "notes_title_windows", title);
  }
  for (const folder of ["CON", "a/prn", "Aux.d/x", "com5/b", "a.", "a /b", "b/c "]) {
    await assert.rejects(save(ana, { title: "Carpeta reservada", folder }), (error) => /notes_folder_(windows|shape)/.test(String(causeOf(error).constraint_name)), folder);
  }
  for (const title of ["Contacto", "COM10", "Console", "lpt", "Nulo"]) assert.equal((await save(ana, { title })).status, "created", title);
  assert.equal((await save(ana, { title: "Con carpeta", folder: "Comunes/Auxiliar" })).folder, "Comunes/Auxiliar");
});

test("a title is unique ignoring case but not accents, and a rename onto a live title is refused (RC-01)", async () => {
  await save(ana, { title: "Perfil" });
  await assert.rejects(save(ana, { title: "perfil" }), (error) => causeOf(error).constraint_name === "notes_owner_title_unique");
  await save(ana, { title: "Café" });
  const cafe = await save(ana, { title: "Cafe" });
  await assert.rejects(call(ana, sql`select * from nodex.rename_note(${cafe.id}, 1, 'café')`), (error) => causeOf(error).constraint_name === "notes_owner_title_unique");
  assert.equal((await rowOf(ana, cafe.id)).title, "Cafe", "the refused rename left the note as it was");
});

test("links and tags are derived from the body and nobody writes them (RC-03, RC-52)", async () => {
  const body = [
    "# Perfil",
    "Hola #Equipo y #equipo, también #proyecto/alfa-1 y [[Otra#Sección]], [[otra]] y [[Café|con leche]] y [[ Espacios ]]. Y #canción. PR #1044, color #141414, #2ea7ff y #278-.",
    "`#enCodigo` y `[[EnCodigo]]` y texto#pegado y http://x.com/#ancla",
    "```",
    "#enBloque [[EnBloque]]",
    "```",
    "``[[Doble`x]]`` y ~~~",
    "[[EnTilde]]",
    "~~~",
    "[[#solo]] [[]] [[Salta\nlinea]] [[Salta\r\nlinea|x]]",
  ].join("\n");
  const note = await save(ana, { title: "Derivadas", body });
  const row = await rowOf(ana, note.id);
  assert.deepEqual(row.link_targets, ["Otra", "Café", "Espacios"]);
  assert.deepEqual(row.tags, ["equipo", "proyecto/alfa-1", "canción"]);

  // Refused before any grant is read: a generated column takes no value but its own.
  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`update nodex.notes set tags = '{x}'`)));
  await assert.rejects(db`update nodex.notes set tags = '{x}'`, /can only be updated to DEFAULT/);

  const backlinks = await asPerson(ana, (tx) =>
    tx
      .execute<{ title: string }>(sql`select title from nodex.notes where nodex.lower_all(link_targets) @> array[lower('OTRA')] and deleted_at is null`)
      .then((rows) => rows.map((r) => r.title)),
  );
  assert.deepEqual(backlinks, ["Derivadas"]);
});

test("a rename rewrites links outside code and leaves code as written (RC-03, RC-06)", async () => {
  const target = await save(ana, { title: "Meta de código", body: "yo" });
  const code = ["fuera [[Meta de código]]", "`[[Meta de código]]` y ``a`b [[Meta de código]]``", "```", "[[Meta de código]]", "```", "~~~", "[[Meta de código]]", "~~~"].join("\n");
  const coded = await save(ana, { title: "Con código", body: code });
  const only = await save(ana, { title: "Solo código", body: "`[[Meta de código]]` y ~~~\n[[Meta de código]]\n~~~" });
  assert.deepEqual((await rowOf(ana, only.id)).link_targets, [], "a link in code is no link");
  const renamed = await call(ana, sql`select * from nodex.rename_note(${target.id}, 1, 'Meta nueva', 'web')`);
  assert.equal(renamed.changed, 1, "a note whose only links sit in code is not rewritten");
  assert.equal((await rowOf(ana, coded.id)).body, code.replace("fuera [[Meta de código]]", "fuera [[Meta nueva]]"));
  assert.equal((await rowOf(ana, only.id)).version, 1);
});

test("renaming a note rewrites its three link forms in the person's other notes, in one transaction (RC-06)", async () => {
  const target = await save(ana, { title: "Perfil base", body: "yo" });
  const linker = await save(ana, { title: "Enlaza", body: "a [[Perfil base]], b [[perfil base|el perfil]], c [[Perfil base#Datos]], d [[ Perfil base ]], e [[Perfil base extra]], f [[Otro]]" });
  const bystander = await save(ana, { title: "Ajena", body: "nada que ver [[Otro]]" });
  const strangers = await save(beto, { title: "Enlaza de Beto", body: "[[Perfil base]]" });

  const renamed = await call(ana, sql`select * from nodex.rename_note(${target.id}, 1, 'Mi perfil', 'claude')`);
  assert.deepEqual([renamed.status, renamed.changed, renamed.version, renamed.title], ["renamed", 1, 2, "Mi perfil"]);

  const after = await rowOf(ana, linker.id);
  assert.equal(after.body, "a [[Mi perfil]], b [[Mi perfil|el perfil]], c [[Mi perfil#Datos]], d [[Mi perfil]], e [[Perfil base extra]], f [[Otro]]");
  assert.deepEqual(after.link_targets, ["Mi perfil", "Perfil base extra", "Otro"]);
  assert.equal(after.version, 2);
  assert.deepEqual((await versionsOf(ana, linker.id)).map((v) => v.version), [1], "the rewritten note keeps what it was");
  assert.equal((await rowOf(ana, bystander.id)).version, 1, "a note with no such link is untouched");
  assert.equal((await rowOf(beto, strangers.id)).body, "[[Perfil base]]", "another person's note is untouched");

  await assert.rejects(call(ana, sql`select * from nodex.rename_note(${target.id}, null, 'Sin base')`), refusedWith("base_version_required"));
  const stale = await call(ana, sql`select * from nodex.rename_note(${target.id}, 1, 'Otra vez')`);
  assert.deepEqual([stale.status, stale.title], ["conflict", "Mi perfil"]);
});

test("a rename that cannot finish rolls its rewrites back (RNC-02)", async () => {
  const target = await save(ana, { title: "Origen", body: "x" });
  await save(ana, { title: "Destino" });
  const linker = await save(ana, { title: "Enlaza origen", body: "[[Origen]]" });
  await assert.rejects(call(ana, sql`select * from nodex.rename_note(${target.id}, 1, 'destino')`));
  assert.equal((await rowOf(ana, linker.id)).body, "[[Origen]]");
  assert.equal((await rowOf(ana, target.id)).title, "Origen");

  // The rewrite that would push a linker past the limit fails the whole rename.
  const long = await save(ana, { title: "Larga enlazada", body: "[[Origen]] ".repeat(9_000) });
  await assert.rejects(call(ana, sql`select * from nodex.rename_note(${target.id}, 1, ${"N".repeat(100)})`), refusedWith("body_too_long"));
  assert.equal((await rowOf(ana, target.id)).title, "Origen");
  assert.equal((await rowOf(ana, long.id)).version, 1);
  assert.equal((await versionsOf(ana, target.id)).length, 0, "no history row survived the rollback");
});

const found = (who: Person, query: string) =>
  asPerson(who, (tx) =>
    tx
      .execute<{ title: string }>(searchSelect(query, narrowing({ folder: "", tag: "" }), SEARCH_LIMIT))
      .then((rows) => rows.map((r) => r.title)),
  );

test("«cucuta» finds «Cúcuta», ranks the title over the body, and a quoted phrase matches the phrase (RC-51)", async () => {
  await save(ana, { title: "Viajes", body: "Pasamos el fin de semana en Cúcuta con la familia" });
  await save(ana, { title: "Cúcuta", body: "Frontera" });
  await save(ana, { title: "Ciudades", body: "Cucuta y otras; la familia pasamos aparte" });

  assert.deepEqual(await found(ana, "cucuta"), ["Cúcuta", "Ciudades", "Viajes"]);
  assert.deepEqual(await found(ana, "CÚCUTA"), ["Cúcuta", "Ciudades", "Viajes"]);
  assert.deepEqual(await found(ana, '"pasamos el fin de semana"'), ["Viajes"]);
  assert.deepEqual(await found(beto, "cucuta"), []);
});

test("search stems Spanish, takes the last word as a prefix, falls back to OR, forgives a typo in a title and survives tsquery syntax (RC-51)", async () => {
  const dora = await person();
  try {
    await save(dora, { title: "Pagos de enero", body: "lo del arriendo" });
    await save(dora, { title: "Recibos", body: "toca pagar la luz" });
    assert.deepEqual((await found(dora, "pago")).sort(), ["Pagos de enero", "Recibos"], "singular, plural and infinitive share a stem");
    assert.deepEqual((await found(dora, "pagos")).sort(), ["Pagos de enero", "Recibos"]);

    await save(dora, { title: "Avícola Don Pepe", body: "granja de gallinas ponedoras" });
    await save(dora, { title: "Avícola", body: "otra granja" });
    assert.deepEqual((await found(dora, "avic")).sort(), ["Avícola", "Avícola Don Pepe"], "the last word is a prefix");
    assert.deepEqual(await found(dora, "gallinas avic"), ["Avícola Don Pepe"], "the words before it stay whole");
    assert.deepEqual(await found(dora, "avicla"), ["Avícola"], "a typo in a short title finds it by trigrams");

    assert.deepEqual(await found(dora, "gallinas camiones"), ["Avícola Don Pepe"], "the OR runs when the AND finds nothing");
    await save(dora, { title: "Flota", body: "gallinas y camiones" });
    assert.deepEqual(await found(dora, "gallinas camiones"), ["Flota"], "the AND answers alone when it finds something");
    assert.deepEqual(await found(dora, "gallinas -camiones"), ["Avícola Don Pepe"], "a minus excludes the word");

    await save(dora, { title: "Plan", body: "el viaje de junio" });
    await save(dora, { title: "Otro", body: "texto #viaje" });
    assert.deepEqual(await found(dora, "viaje"), ["Otro", "Plan"], "a tag outweighs the same word in a body");

    for (const hostile of ["a & | ! (", "'", '"', ":*", "<->", "\\", "!!", "()", "-", "ñ:*)", "x'); select 1; --"]) {
      await assert.doesNotReject(found(dora, hostile), hostile);
    }
    assert.deepEqual(await found(dora, "a & | ! ("), []);
  } finally {
    await db`delete from auth.users where id = ${dora.id}`;
  }
});

test("the index narrows to a folder with its subfolders and to a tag, and search answers at most 20 with a snippet (RC-51, RC-15)", async () => {
  const carla = await person();
  try {
    await save(carla, { title: "Raíz", body: "tema #viaje" });
    await save(carla, { title: "Uno", folder: "Personal", body: "tema #viaje" });
    await save(carla, { title: "Dos", folder: "Personal/Salud", body: "tema" });
    await save(carla, { title: "Tres", folder: "PersonalOtra", body: "tema" });
    const titles = (narrow: { folder: string; tag: string }) =>
      asPerson(carla, (tx) =>
        tx
          .execute<{ title: string }>(sql`select k.title from nodex.notes k where k.deleted_at is null ${narrowing(narrow)} order by k.title`)
          .then((rows) => rows.map((r) => r.title)),
      );
    assert.deepEqual(await titles({ folder: "Personal", tag: "" }), ["Dos", "Uno"]);
    assert.deepEqual(await titles({ folder: "", tag: "viaje" }), ["Raíz", "Uno"]);
    assert.deepEqual(await titles({ folder: "Personal", tag: "viaje" }), ["Uno"]);

    for (let i = 0; i < 22; i++) await save(carla, { title: `Muchas ${i}`, body: "palabra repetida" });
    const snippets = (query: string) =>
      asPerson(carla, (tx) =>
        tx.execute<{ snippet: string }>(searchSelect(query, narrowing({ folder: "", tag: "" }), SEARCH_LIMIT)).then((rows) => rows.map((r) => r.snippet)),
      );
    const hits = await snippets("PALABRA");
    assert.equal(hits.length, 20);
    assert.match(hits[0], /palabra/);
    await save(carla, { title: "Frontera", body: "Pasamos el fin de semana en Cúcuta con la familia" });
    assert.match((await snippets("cucuta"))[0], /Cúcuta/);
  } finally {
    await db`delete from auth.users where id = ${carla.id}`;
  }
});

test("an append from two connections at once lands both lines and creates the note once (RC-12)", async () => {
  const title = "2026-11-28";
  const [one, two] = await Promise.all([append(ana, title, "- 09:00 uno", "Diario"), append(ana, title, "- 09:01 dos", "Diario")]);
  assert.deepEqual([one.status, two.status].sort(), ["appended", "created"]);

  const [diary] = (await notesOf(ana)).filter((n) => n.title === title);
  const row = await rowOf(ana, diary.id);
  assert.deepEqual(row.body.split("\n").sort(), ["- 09:00 uno", "- 09:01 dos"]);
  assert.equal(row.version, 2);
  assert.equal((await versionsOf(ana, diary.id)).length, 1);

  const [three, four] = await Promise.all([append(ana, title, "- 10:00 tres"), append(ana, title, "- 10:01 cuatro")]);
  assert.deepEqual([three.status, four.status], ["appended", "appended"]);
  assert.equal((await rowOf(ana, diary.id)).body.split("\n").length, 4);
  assert.equal((await rowOf(ana, diary.id)).version, 4);
  assert.equal((await save(ana, { id: diary.id, base: 4, title, folder: "Diario", body: "x\n" })).version, 5);
  assert.equal((await append(ana, title, "- fin")).body, "x\n- fin", "a body that ends in a newline gets no blank line");
});

test("replace_once replaces an exact passage that occurs once, and refuses zero or several with the count (RC-22)", async () => {
  const note = await save(ana, { title: "Pasaje", body: "uno dos dos tres" });
  const many = await call(ana, sql`select * from nodex.replace_once(${note.id}, 'dos', 'X', 'claude')`);
  assert.deepEqual([many.status, many.changed, many.body, many.version], ["many_matches", 2, "uno dos dos tres", 1]);
  const none = await call(ana, sql`select * from nodex.replace_once(${note.id}, 'cuatro', 'X', 'claude')`);
  assert.deepEqual([none.status, none.changed, none.version], ["no_match", 0, 1]);
  assert.equal((await versionsOf(ana, note.id)).length, 0, "a refusal writes no history");

  const one = await call(ana, sql`select * from nodex.replace_once(${note.id}, 'tres', '3 [[Otra]]', 'claude')`);
  assert.deepEqual([one.status, one.changed, one.body, one.version, one.saved_from], ["replaced", 1, "uno dos dos 3 [[Otra]]", 2, "claude"]);
  assert.deepEqual((await versionsOf(ana, note.id)).map((v) => [v.version, v.body]), [[1, "uno dos dos tres"]]);
  assert.deepEqual((await rowOf(ana, note.id)).link_targets, ["Otra"]);
  await assert.rejects(call(ana, sql`select * from nodex.replace_once(${note.id}, '', 'X', 'claude')`), refusedWith("empty_passage"));

  const overlap = await save(ana, { title: "Solapes", body: "aaa" });
  const twice = await call(ana, sql`select * from nodex.replace_once(${overlap.id}, 'aa', 'b', 'claude')`);
  assert.deepEqual([twice.status, twice.changed, twice.body], ["many_matches", 2, "aaa"], "overlapping occurrences count");
});

test("a card number that passes Luhn is refused without echoing it, and nothing is stored (RC-26)", async () => {
  const card = "4111 1111 1111 1111";
  await assert.rejects(save(ana, { title: "Tarjeta", body: `Compras\nla mía es ${card} vence 12/30` }), (error) => {
    const cause = causeOf(error);
    return cause.message === "secret_refused" && cause.detail === "body line 2: card_number" && !JSON.stringify(cause).includes("4111");
  });
  await assert.rejects(save(ana, { title: "4111-1111-1111-1111" }), (error) => causeOf(error).detail === "title line 1: card_number");
  await assert.rejects(save(ana, { title: "Referencia", body: "ref 12 4111 1111 1111 1111" }), refusedWith("secret_refused"), "a short group before the card hides nothing");
  await assert.rejects(save(ana, { title: "Referencia", body: "ref 1234-4111111111111111" }), refusedWith("secret_refused"));
  await assert.rejects(save(ana, { title: "Carpeta tarjeta", folder: "Pagos/4111111111111111" }), (error) => causeOf(error).message === "secret_refused" && causeOf(error).detail === "folder line 1: card_number");
  await assert.rejects(append(ana, "Diario 3", "- 09:00 nada", "4111 1111 1111 1111"), refusedWith("secret_refused"));
  await assert.rejects(append(ana, "Diario 2", `- 09:00 pagué con 4111111111111111`), refusedWith("secret_refused"));

  const ok = await save(ana, { title: "Casi tarjeta", body: "1234 5678 9012 3456 y 1234567890123456 y serie 12345678901234567890 y 2026-11-28 y 300 123 4567" });
  assert.equal(ok.status, "created");
  const stored = await asPerson(ana, (tx) => tx.execute<{ title: string }>(sql`select title from nodex.notes where title in ('Tarjeta', 'Diario 2', 'Diario 3', 'Carpeta tarjeta')`).then((r) => r.length));
  assert.equal(stored, 0);

  const mine = await save(ana, { title: "Editable", body: "limpia" });
  await assert.rejects(call(ana, sql`select * from nodex.replace_once(${mine.id}, 'limpia', ${card}, 'claude')`), refusedWith("secret_refused"));
  assert.equal((await rowOf(ana, mine.id)).body, "limpia");
});

test("a trashed note leaves the live notes but keeps its row and history until it is emptied (RC-08)", async () => {
  const note = await save(ana, { title: "Papelera", body: "v1" });
  await save(ana, { id: note.id, base: 1, title: "Papelera", body: "v2" });
  const trashed = await call(ana, sql`select * from nodex.trash_note(${note.id})`);
  assert.equal(trashed.status, "trashed");
  assert.equal((await notesOf(ana)).some((n) => n.id === note.id), false);
  assert.notEqual((await rowOf(ana, note.id)).deleted_at, null);
  assert.equal((await versionsOf(ana, note.id)).length, 1);

  await assert.rejects(save(ana, { id: note.id, base: 2, title: "Papelera", body: "v3" }), refusedWith("note_trashed"));
  await assert.rejects(call(ana, sql`select * from nodex.replace_once(${note.id}, 'v2', 'v3', 'web')`), refusedWith("note_trashed"));

  await assert.rejects(call(ana, sql`select * from nodex.purge_note(${(await save(ana, { title: "Viva" })).id})`), refusedWith("note_not_in_trash"));
  await assert.rejects(call(beto, sql`select * from nodex.purge_note(${note.id})`), refusedWith("note_not_in_trash"));
  assert.equal((await versionsOf(ana, note.id)).length, 1, "another person's emptying reached nothing");

  const purged = await call(ana, sql`select * from nodex.purge_note(${note.id})`);
  assert.equal(purged.status, "purged");
  assert.equal(await rowOf(ana, note.id), undefined);
  assert.equal((await versionsOf(ana, note.id)).length, 0, "the history goes with the note");
});

test("restoring puts a note back, or names the note that took its title meanwhile (RC-08)", async () => {
  const old = await save(ana, { title: "Retorno", body: "original" });
  await call(ana, sql`select * from nodex.trash_note(${old.id})`);
  assert.deepEqual((await asPerson(ana, (tx) => tx.execute(sql`select 1 from nodex.notes where lower(title) = 'retorno' and deleted_at is null`))).length, 0);

  const taker = await save(ana, { title: "retorno", body: "nueva" });
  const refused = await call(ana, sql`select * from nodex.restore_note(${old.id})`);
  assert.deepEqual([refused.status, refused.other_id], ["title_taken", taker.id]);
  assert.notEqual((await rowOf(ana, old.id)).deleted_at, null, "a refused restore leaves it in the trash");

  await call(ana, sql`select * from nodex.trash_note(${taker.id})`);
  const back = await call(ana, sql`select * from nodex.restore_note(${old.id})`);
  assert.deepEqual([back.status, back.body], ["restored", "original"]);
  assert.equal((await rowOf(ana, old.id)).deleted_at, null);
});

test("a person edits their own map layout and no one else's (RC-103)", async () => {
  const positions = JSON.stringify({ [randomUUID()]: { x: 1, y: 2 } });
  await asPerson(ana, (tx) => tx.execute(sql`insert into nodex.map_layout (owner_user_id, positions) values (${ana.id}, ${positions}::jsonb)`));
  await asPerson(ana, (tx) => tx.execute(sql`update nodex.map_layout set positions = '{}'::jsonb, saved_at = now()`));
  await assert.rejects(
    asPerson(ana, (tx) => tx.execute(sql`insert into nodex.map_layout (owner_user_id, positions) values (${beto.id}, '{}'::jsonb)`)),
    (error) => /row-level security/.test(String(causeOf(error).message)),
  );
  assert.equal((await asPerson(beto, (tx) => tx.execute(sql`select 1 from nodex.map_layout`))).length, 0);
  assert.equal((await asPerson(ana, (tx) => tx.execute(sql`select 1 from nodex.map_layout`))).length, 1);
  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`delete from nodex.map_layout`)), denied);
});

test("a reveal is logged for its owner alone, appended and never changed, and only for a secret that exists (RC-43)", async () => {
  const note = await save(ana, { title: `Lecturas ${randomUUID()}`, body: "x" });
  const reveal = (who: Person, label: string, source: string, via: string | null) =>
    asPerson(who, (tx) => tx.execute(sql`insert into nodex.secret_reveals (owner_user_id, note_id, label, source, via) values (${who.id}, ${note.id}, ${label}, ${source}, ${via})`));
  const rlsRefused = (error: unknown) => /row-level security/.test(String(causeOf(error).message));
  await asPerson(ana, (tx) => tx.execute(sql`insert into nodex.secrets (note_id, owner_user_id, label, ciphertext, iv, auth_tag) values (${note.id}, ${ana.id}, 'Wi-Fi', 'c', 'i', 't')`));
  await reveal(ana, "Wi-Fi", "web", null);
  await reveal(ana, "Wi-Fi", "claude", "Claude Code");
  await assert.rejects(reveal(ana, "Otro", "web", null), rlsRefused, "no secret, no log row");
  await assert.rejects(reveal(beto, "Wi-Fi", "web", null), rlsRefused);
  await assert.rejects(reveal(ana, "Wi-Fi", "claude", null), (error) => causeOf(error).constraint_name === "secret_reveals_via_for_claude");
  assert.equal((await asPerson(ana, (tx) => tx.execute(sql`select 1 from nodex.secret_reveals`))).length, 2);
  assert.equal((await asPerson(beto, (tx) => tx.execute(sql`select 1 from nodex.secret_reveals`))).length, 0);
  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`update nodex.secret_reveals set label = 'x'`)), denied);
  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`delete from nodex.secret_reveals`)), denied);
});

// A person with a note, one server-sealed secret and `keys` live keys; the people are removed with the run.
async function reader(keys = 1) {
  const who = await person();
  readers.push(who.id);
  const note = await save(who, { title: `Límites ${randomUUID()}`, body: "x" });
  await asPerson(who, (tx) => tx.execute(sql`insert into nodex.secrets (note_id, owner_user_id, label, ciphertext, iv, auth_tag) values (${note.id}, ${who.id}, 'Wi-Fi', 'c', 'i', 't')`));
  const ids: string[] = [];
  for (let i = 0; i < keys; i++) ids.push((await call<{ id: string }>(who, sql`select nodex.mint_key(${`llave ${i}`}, ${randomUUID()}) as id`)).id);
  return { who, note, keys: ids };
}

const gate = (who: Person, noteId: string, caller: string) =>
  call<{ status: string; reveal_id: string | null; attempted: number }>(who, sql`select * from nodex.claude_read_gate(${noteId}, 'Wi-Fi', ${caller}, 'Claude Code')`);

const liveKeys = async (who: Person) => (await asPerson(who, (tx) => tx.execute(sql`select 1 from nodex.keys where revoked_at is null`))).length;

test("a caller reads 10 values an hour: the 11th is refused, logged as revoked and costs its key, and no other key (RC-48)", async () => {
  const { who, note, keys } = await reader(2);
  for (let i = 0; i < 10; i++) assert.equal((await gate(who, note.id, keys[0])).status, "ok");
  const over = await gate(who, note.id, keys[0]);
  assert.deepEqual([over.status, over.reveal_id, over.attempted], ["hour", null, 11]);
  assert.equal(await liveKeys(who), 1, "only the offending key is revoked");
  const rows = await db`select outcome, count(*)::int as n from nodex.secret_reveals where owner_user_id = ${who.id} and caller_id = ${keys[0]} group by outcome order by outcome`;
  assert.deepEqual(rows.map((row) => [row.outcome, row.n]), [["revealed", 10], ["revoked", 1]]);
  assert.equal((await gate(who, note.id, keys[1])).status, "ok", "the other key keeps its own count");
});

test("a caller reads 30 values a day, counted over a rolling day; an older read no longer counts (RC-48)", async () => {
  const { who, note, keys } = await reader();
  const insert = (hoursAgo: number, n: number) =>
    db`insert into nodex.secret_reveals (owner_user_id, note_id, label, source, via, caller_id, revealed_at, alerted_at)
       select ${who.id}, ${note.id}, 'Wi-Fi', 'claude', 'Claude Code', ${keys[0]}, now() - make_interval(hours => ${hoursAgo}) - make_interval(secs => g), now() from generate_series(1, ${n}) g`;
  await insert(25, 50);
  assert.equal((await gate(who, note.id, keys[0])).status, "ok", "reads older than a day are not counted");
  await insert(3, 29);
  const over = await gate(who, note.id, keys[0]);
  assert.deepEqual([over.status, over.attempted], ["day", 31]);
  assert.equal(await liveKeys(who), 0);
});

test("two reads at the limit at once: one passes and one is refused (RC-48)", async () => {
  const { who, note, keys } = await reader();
  for (let i = 0; i < 9; i++) await gate(who, note.id, keys[0]);
  const statuses = (await Promise.all([gate(who, note.id, keys[0]), gate(who, note.id, keys[0])])).map((row) => row.status).sort();
  assert.deepEqual(statuses, ["hour", "ok"]);
});

test("a connection's reads count together across the keys it re-mints, and revoking takes every live key of it (RC-48)", async () => {
  const { who, note } = await reader(0);
  const [{ id: client }] = await db<{ id: string }[]>`select private.nodex_register_oauth_client('Claude web', ${db.array(["https://claude.ai/cb"])}) as id`;
  clients.push(client);
  await db`insert into nodex.keys (owner_user_id, name, hash, client_id, revoked_at) values (${who.id}, 'old', ${randomUUID()}, ${client}, now())`;
  await db`insert into nodex.keys (owner_user_id, name, hash, client_id) values (${who.id}, 'new', ${randomUUID()}, ${client})`;
  for (let i = 0; i < 10; i++) await gate(who, note.id, client);
  assert.equal((await gate(who, note.id, client)).status, "hour");
  assert.equal(await liveKeys(who), 0);
});

test("a read waiting for its mail is claimed once; none is claimed inside 15 minutes of the last mail (RC-49)", async () => {
  const { who, note, keys } = await reader();
  const take = (owner: string) => db`select * from private.nodex_take_alerts(${owner})`;
  const owners = async () => (await db`select private.nodex_alert_owners() as owner`).map((row) => row.owner);
  await gate(who, note.id, keys[0]);
  assert.ok((await owners()).includes(who.id));
  const first = await Promise.all([take(who.id), take(who.id)]);
  assert.deepEqual(first.map((rows) => rows.length).sort(), [0, 1], "two parallel claims share one read");
  await gate(who, note.id, keys[0]);
  await gate(who, note.id, keys[0]);
  assert.equal((await take(who.id)).length, 0, "inside the window the reads wait");
  assert.ok((await owners()).includes(who.id));
  await db`update nodex.secret_reveals set alerted_at = now() - interval '20 minutes' where owner_user_id = ${who.id} and alerted_at is not null`;
  const summary = await take(who.id);
  assert.equal(summary.length, 2);
  assert.deepEqual([summary[0].label, summary[0].via, summary[0].email.endsWith("@example.invalid")], ["Wi-Fi", "Claude Code", true]);
  assert.equal((await take(who.id)).length, 0, "a read is never claimed twice");
  assert.ok(!(await owners()).includes(who.id));
});

test("no API role runs the alert claim or the gate's key lookup (RC-49)", async () => {
  for (const statement of [sql`select * from private.nodex_take_alerts(${ana.id})`, sql`select private.nodex_alert_owners()`]) {
    await assert.rejects(asPerson(ana, (tx) => tx.execute(statement)), denied);
  }
});

test("a vault is the person's own, made once and never changed; a «solo yo» secret never carries a server key version (RC-45)", async () => {
  const insertVault = (who: Person, iterations: number, owner: string = who.id) =>
    asPerson(who, (tx) => tx.execute(sql`insert into nodex.vault (owner_user_id, kdf, iterations, salt, verifier, verifier_iv) values (${owner}, 'pbkdf2-sha256', ${iterations}, 's', 'v', 'i')`));
  await assert.rejects(insertVault(ana, 1000), (error) => causeOf(error).constraint_name === "vault_iterations_floor");
  await assert.rejects(insertVault(ana, 600000, beto.id), (error) => /row-level security/.test(String(causeOf(error).message)));
  await insertVault(ana, 600000);
  await assert.rejects(insertVault(ana, 600000), (error) => causeOf(error).code === "23505");
  assert.equal((await asPerson(beto, (tx) => tx.execute(sql`select 1 from nodex.vault`))).length, 0);
  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`update nodex.vault set salt = 'x'`)), denied);
  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`delete from nodex.vault`)), denied);

  const note = await save(ana, { title: `Bóveda ${randomUUID()}`, body: "x" });
  const secret = (sealedBy: string, keyVersion: number, label: string) =>
    asPerson(ana, (tx) => tx.execute(sql`insert into nodex.secrets (note_id, owner_user_id, label, sealed_by, ciphertext, iv, auth_tag, key_version) values (${note.id}, ${ana.id}, ${label}, ${sealedBy}, 'c', 'i', 't', ${keyVersion})`));
  await assert.rejects(secret("browser", 1, "A"), (error) => causeOf(error).constraint_name === "secrets_sealed_by_key_version");
  await assert.rejects(secret("server", 0, "B"), (error) => causeOf(error).constraint_name === "secrets_sealed_by_key_version");
  // «other» breaks both checks; Postgres names whichever it evaluates first.
  await assert.rejects(secret("other", 1, "C"), (error) => causeOf(error).code === "23514");
  await secret("browser", 0, "D");
  await secret("server", 1, "E");
});

const keyHash = () => randomUUID().replaceAll("-", "").repeat(2);
const ownerOf = (hash: string) => db`select private.nodex_key_owner(${hash}) as owner`.then((rows) => rows[0].owner as string | null);

test("a key lists without its hash, revokes, and a revoked and an unknown key answer alike (RC-17, RNC-10)", async () => {
  const hash = keyHash();
  const { id } = await call<{ id: string }>(ana, sql`select nodex.mint_key('Claude Code', ${hash}) as id`);
  assert.equal(await ownerOf(hash), ana.id);
  const listed = await asPerson(ana, (tx) => tx.execute<{ name: string; last_used_at: Date | null }>(sql`select name, last_used_at from nodex.keys`).then((rows) => [...rows]));
  assert.deepEqual(listed.map((k) => k.name), ["Claude Code"]);
  assert.notEqual(listed[0].last_used_at, null, "the first request stamped it");
  assert.equal((await asPerson(beto, (tx) => tx.execute(sql`select 1 from nodex.keys`))).length, 0);

  const revoke = (who: Person) => call<{ revoked: boolean }>(who, sql`select nodex.revoke_key(${id}) as revoked`).then((row) => row.revoked);
  assert.equal(await revoke(beto), false);
  assert.equal(await ownerOf(hash), ana.id, "another person revoked nothing");

  assert.equal(await revoke(ana), true);
  assert.equal(await ownerOf(hash), null);
  assert.equal(await ownerOf(keyHash()), null);
});

async function consent(who: Person, client: string, challenge: string, redirect: string) {
  const code = keyHash();
  await asPerson(who, (tx) =>
    tx.execute(sql`insert into nodex.oauth_codes (owner_user_id, client_id, code_hash, code_challenge, redirect_uri) values (${who.id}, ${client}, ${code}, ${challenge}, ${redirect})`),
  );
  return code;
}
const exchange = (code: string, challenge: string, client: string, redirect: string, key: string) =>
  db`select private.nodex_exchange_oauth_code(${code}, ${challenge}, ${client}, ${redirect}, ${key}) as owner`.then((rows) => rows[0].owner as string | null);

test("a code is redeemed once and with its verifier; a replay revokes the key it bought; a new connection replaces the old key (RC-16)", async () => {
  const [{ id: client }] = await db<{ id: string }[]>`select private.nodex_register_oauth_client('Claude', ${db.array(["https://claude.ai/cb"])}) as id`;
  clients.push(client);
  const redirect = "https://claude.ai/cb";

  const code = await consent(ana, client, "challenge-1", redirect);
  assert.equal(await exchange(code, "other-verifier", client, redirect, keyHash()), null, "a wrong verifier buys nothing");
  assert.equal(await exchange(code, "challenge-1", client, "https://evil.example/cb", keyHash()), null, "a wrong redirect buys nothing");
  const first = keyHash();
  assert.equal(await exchange(code, "challenge-1", client, redirect, first), ana.id);
  assert.equal(await ownerOf(first), ana.id);

  assert.equal(await exchange(code, "challenge-1", client, redirect, keyHash()), null, "a code is redeemed once");
  assert.equal(await ownerOf(first), null, "the replay revoked the key the code bought");

  const second = keyHash();
  assert.equal(await exchange(await consent(ana, client, "c2", redirect), "c2", client, redirect, second), ana.id);
  const third = keyHash();
  assert.equal(await exchange(await consent(ana, client, "c3", redirect), "c3", client, redirect, third), ana.id);
  assert.equal(await ownerOf(second), null, "a new connection of the same client replaces the earlier key");
  assert.equal(await ownerOf(third), ana.id);

  await db`update nodex.oauth_clients set last_active_at = now() - interval '29 days' where id = ${client}`;
  await ownerOf(third);
  const [{ fresh }] = await db<{ fresh: boolean }[]>`select last_active_at > now() - interval '1 minute' as fresh from nodex.oauth_clients where id = ${client}`;
  assert.equal(fresh, true, "using a key keeps its client from being swept as idle");

  const stale = await consent(ana, client, "c4", redirect);
  await db`update nodex.oauth_codes set created_at = now() - interval '11 minutes' where code_hash = ${stale}`;
  assert.equal(await exchange(stale, "c4", client, redirect, keyHash()), null, "a code expires after ten minutes");

  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`insert into nodex.oauth_codes (owner_user_id, client_id, code_hash, code_challenge, redirect_uri) values (${beto.id}, ${client}, 'forged', 'c', ${redirect})`)), (error) =>
    /row-level security/.test(String(causeOf(error).message)),
  );
});

test("registration is throttled per caller and the allow-list answers by function (RC-16, RC-27)", async () => {
  const source = `check-db-${randomUUID()}`;
  sources.push(source);
  const claim = () => db`select private.nodex_claim_oauth_call('register', ${source}, 2, 3600) as wait`.then((rows) => rows[0].wait as number);
  assert.deepEqual([await claim(), await claim()], [0, 0]);
  assert.ok((await claim()) > 0, "the third call in the window waits");
  const [{ wait }] = await db<{ wait: number }[]>`select private.nodex_claim_oauth_call('register', ${`${source}-other`}, 2, 3600) as wait`;
  sources.push(`${source}-other`);
  assert.equal(wait, 0, "another caller has its own window");

  const email = `${randomUUID()}@example.invalid`;
  await db`insert into nodex.allowed_emails (email) values (${email})`;
  const allowed = (address: string) => db`select private.nodex_email_allowed(${address}) as ok`.then((rows) => rows[0].ok as boolean);
  assert.deepEqual([await allowed(email.toUpperCase()), await allowed("nadie@example.invalid")], [true, false]);
  await db`delete from nodex.allowed_emails where email = ${email}`;
});

type Ref = { id: string; title: string };
type Place = { replaces?: Ref[]; replacedBy?: Ref[]; current?: Ref[]; chain?: Ref[] };
const placeOf = (who: Person, id: string) => call<{ v: Place }>(who, sql`select nodex.vigencia_of(${id}::uuid) as v`).then((row) => row.v);
const titles = (refs: Ref[] | undefined) => (refs ?? []).map((ref) => ref.title).sort();
const hintsOf = (who: Person, id: string) =>
  asPerson(who, (tx) => tx.execute<{ title: string }>(sql`select title from nodex.open_hints(${id}::uuid)`).then((rows) => rows.map((row) => row.title).sort()));

test("«Reemplaza a:» makes a chain: the old note says who replaced it, who is current, and the path to it (RC-53, RC-54)", async () => {
  const a = await save(ana, { title: "Cadena A", body: "uno" });
  const b = await save(ana, { title: "Cadena B", body: "Reemplaza a: [[cadena a]]\ndos" });
  const c = await save(ana, { title: "Cadena C", body: "- **Reemplaza a:** [[Cadena B]]" });
  const first = await placeOf(ana, a.id);
  assert.deepEqual(titles(first.replacedBy), ["Cadena B"]);
  assert.deepEqual(titles(first.current), ["Cadena C"]);
  assert.deepEqual(first.chain?.map((ref) => ref.title), ["Cadena A", "Cadena B", "Cadena C"]);
  assert.deepEqual(titles((await placeOf(ana, b.id)).replaces), ["Cadena A"]);
  assert.deepEqual(await placeOf(ana, c.id), { replaces: [{ id: b.id, title: "Cadena B" }] });

  // A line in code replaces nothing, and dropping the line drops the edge on the next save.
  await save(ana, { id: c.id, base: 1, title: "Cadena C", body: "```\nReemplaza a: [[Cadena B]]\n```" });
  assert.equal((await placeOf(ana, b.id)).replacedBy, undefined);
  assert.deepEqual(titles((await placeOf(ana, a.id)).current), ["Cadena B"]);
  await save(ana, { id: b.id, base: 1, title: "Cadena B", body: "dos" });
  assert.deepEqual(await placeOf(ana, a.id), {});

  // A trashed note replaces nothing.
  await save(ana, { id: b.id, base: 2, title: "Cadena B", body: "Reemplaza a: [[Cadena A]]" });
  assert.deepEqual(titles((await placeOf(ana, a.id)).current), ["Cadena B"]);
  await call(ana, sql`select * from nodex.trash_note(${b.id})`);
  assert.deepEqual(await placeOf(ana, a.id), {});
});

test("a note replaced by two notes has two heads (RC-53)", async () => {
  const x = await save(ana, { title: "Rama X", body: "x" });
  await save(ana, { title: "Rama Y", body: "Reemplaza a: [[Rama X]]" });
  await save(ana, { title: "Rama Z", body: "Reemplaza a: [[Rama X]]" });
  assert.deepEqual(titles((await placeOf(ana, x.id)).current), ["Rama Y", "Rama Z"]);
});

test("a save that would close a loop is refused as replacement_cycle and writes nothing (RC-53)", async () => {
  const p = await save(ana, { title: "Bucle P", body: "p" });
  const q = await save(ana, { title: "Bucle Q", body: "Reemplaza a: [[Bucle P]]" });
  const r = await save(ana, { title: "Bucle R", body: "Reemplaza a: [[Bucle Q]]" });
  await assert.rejects(save(ana, { id: p.id, base: 1, title: "Bucle P", body: "Reemplaza a: [[Bucle R]]" }), refusedWith("replacement_cycle"));
  await assert.rejects(save(ana, { id: p.id, base: 1, title: "Bucle P", body: "Reemplaza a: [[Bucle P]]" }), refusedWith("replacement_cycle"));
  await assert.rejects(append(ana, "Bucle Q", "Reemplaza a: [[Bucle R]]"), refusedWith("replacement_cycle"));
  assert.equal((await rowOf(ana, p.id)).version, 1);
  assert.equal((await rowOf(ana, q.id)).version, 1);
  assert.deepEqual(titles((await placeOf(ana, p.id)).current), ["Bucle R"]);
  assert.equal(r.status, "created");
});

test("a person reads only their own replacements and hints, and writes none (RC-53, RNC-01)", async () => {
  const old = await save(ana, { title: "Privada vieja", body: "a" });
  await save(ana, { title: "Privada nueva", body: "Reemplaza a: [[Privada vieja]]" });
  const count = (who: Person) => call<{ n: number }>(who, sql`select count(*)::int as n from nodex.replacements`).then((row) => row.n);
  assert.ok((await count(ana)) > 0);
  assert.equal(await count(beto), 0);
  assert.deepEqual(await placeOf(beto, old.id), {});
  await assert.rejects(call(beto, sql`select nodex.dismiss_hint(${old.id}, ${old.id})`), refusedWith("note_not_found"));
});

test("search lists a replaced note after the notes nobody replaced, and drops none (RC-54)", async () => {
  await save(ana, { title: "Zafiro viejo", body: "zafiro zafiro zafiro zafiro" });
  await save(ana, { title: "Zafiro nuevo", body: "Reemplaza a: [[Zafiro viejo]]\nzafiro" });
  const hits = (await found(ana, "zafiro")).filter((title) => title.startsWith("Zafiro"));
  assert.deepEqual(hits, ["Zafiro nuevo", "Zafiro viejo"]);
  const row = await asPerson(ana, (tx) =>
    tx.execute<{ title: string; vigencia: Place }>(searchSelect("zafiro", narrowing({ folder: "", tag: "" }), SEARCH_LIMIT)).then((rows) => rows.find((r) => r.title === "Zafiro viejo")),
  );
  assert.deepEqual(titles(row?.vigencia.current), ["Zafiro nuevo"]);
});

test("a save hints at the live notes of the same topic that say nothing, and the person answers them (RC-55)", async () => {
  await save(ana, { title: "Plan trimestral alfa", folder: "Proyectos", body: "uno" });
  await save(ana, { title: "Plan trimestral alfa copia", folder: "Diario", body: "no entra" });
  const beta = await save(ana, { title: "Plan trimestral beta", folder: "Proyectos", body: "dos" });
  assert.deepEqual(await hintsOf(ana, beta.id), ["Plan trimestral alfa"], "the diary never hints and an unlike title never does");
  assert.deepEqual(await hintsOf(beto, beta.id), []);

  // Answered by a link: the hint goes.
  const linked = await save(ana, { id: beta.id, base: 1, title: "Plan trimestral beta", folder: "Proyectos", body: "dos y [[Plan trimestral alfa]]" });
  assert.deepEqual(await hintsOf(ana, linked.id), []);

  // Dismissed from either side, it does not come back.
  const gamma = await save(ana, { title: "Informe anual omega", body: "uno" });
  const delta = await save(ana, { title: "Informe anual sigma", body: "dos" });
  assert.deepEqual(await hintsOf(ana, delta.id), ["Informe anual omega"]);
  await call(ana, sql`select nodex.dismiss_hint(${gamma.id}, ${delta.id})`);
  assert.deepEqual(await hintsOf(ana, delta.id), []);
  await save(ana, { id: delta.id, base: 1, title: "Informe anual sigma", body: "dos otra vez" });
  assert.deepEqual(await hintsOf(ana, delta.id), []);
  const epsilon = await save(ana, { title: "Informe anual tau", body: "tres" });
  assert.deepEqual(await hintsOf(ana, epsilon.id), ["Informe anual omega", "Informe anual sigma"]);

  // Answered by a replacement, through the same append the web uses.
  await append(ana, "Informe anual tau", "Reemplaza a: [[Informe anual sigma]]");
  assert.deepEqual(await hintsOf(ana, epsilon.id), ["Informe anual omega"]);
});

test("«Cambios» lists the versions Claude saved against the one before, and «Por revisar» finds what asks for a look, for its owner alone (RC-60, RC-61)", async () => {
  const dana = await person();
  readers.push(dana.id);
  const stateV1 = await save(dana, { title: "Pendientes de revisión", folder: "Proyectos", body: "- comprar\n- reservar", from: "claude" });
  await save(dana, { id: stateV1.id, base: 1, title: "Pendientes de revisión", folder: "Proyectos", body: "- comprar\n- reservar\n- pasaportes", from: "claude" });
  await save(dana, { title: "Escrita a mano", body: "la web no entra en «Cambios»", from: "web" });
  await save(dana, { title: "2026-12-02", folder: "Diario", body: "- 09:00 Claude escribe en el diario, que no entra en «Cambios»", from: "claude" });

  const changes = await asPerson(dana, (tx) => tx.execute<ChangeRow>(changesSql()).then((rows) => [...rows]));
  assert.deepEqual(changes.map((row) => [row.title, row.version]), [["Pendientes de revisión", 2], ["Pendientes de revisión", 1]]);
  assert.equal(changes[0].prev_body, "- comprar\n- reservar", "a version comes with the one before it; the diary Claude wrote in is left out");
  assert.equal(changes[1].prev_body, null, "a first version has none");
  assert.deepEqual(await asPerson(beto, (tx) => tx.execute<ChangeRow>(changesSql()).then((rows) => rows.filter((row) => row.title === "Pendientes de revisión"))), []);

  // Links to a replaced note and to a note that does not exist; the diary is never asked about.
  await save(dana, { title: "Reglamento antiguo", body: "a" });
  await save(dana, { title: "Estatuto vigente", body: "Reemplaza a: [[Reglamento antiguo]]" });
  await save(dana, { title: "Citador", body: "ver [[Reglamento antiguo]] y [[Ninguna nota así]]" });
  await save(dana, { title: "2026-12-01", folder: "Diario", body: "[[Otra que no existe]] y [[Reglamento antiguo]]" });

  const replaced = await asPerson(dana, (tx) => tx.execute<ReplacedRow>(replacedSql()).then((rows) => [...rows]));
  assert.deepEqual(replaced.map((row) => [row.title, row.replaced_title, row.by_title]), [["Citador", "Reglamento antiguo", "Estatuto vigente"]]);
  const pending = await asPerson(dana, (tx) => tx.execute<PendingRow>(pendingSql()).then((rows) => [...rows]));
  assert.deepEqual(pending.map((row) => [row.title, row.targets]), [["Citador", ["Ninguna nota así"]]]);

  // Two notes of one topic that say nothing of each other, the newer first; none once dismissed.
  await save(dana, { title: "Informe semestral omega", body: "uno" });
  const sigma = await save(dana, { title: "Informe semestral sigma", body: "dos" });
  const hints = await asPerson(dana, (tx) => tx.execute<HintRow>(hintsSql()).then((rows) => [...rows]));
  assert.deepEqual(hints.map((row) => [row.title, row.other_title]), [["Informe semestral sigma", "Informe semestral omega"]]);
  await call(dana, sql`select nodex.dismiss_hint(${sigma.id}, ${hints[0].other_id})`);
  assert.deepEqual(await asPerson(dana, (tx) => tx.execute<HintRow>(hintsSql()).then((rows) => [...rows])), []);

  // The tags with how many notes carry each, and the folders, as the filters offer them (RC-66).
  await save(dana, { title: "Etiquetada uno", body: "#comun #rara" });
  await save(dana, { title: "Etiquetada dos", body: "#comun" });
  const facets = await asPerson(dana, (tx) => tx.execute<{ folders: string[]; tags: { tag: string; count: number }[] }>(facetsSql()).then((rows) => rows[0]));
  assert.deepEqual(facets.tags, [{ tag: "comun", count: 2 }, { tag: "rara", count: 1 }]);
  assert.deepEqual(facets.folders, ["Diario", "Proyectos"]);

  const states = await asPerson(dana, (tx) => tx.execute<StateRow>(statesSql()).then((rows) => rows.filter((row) => isStateTitle(row.title))));
  assert.deepEqual(states.map((row) => [row.title, row.versions.length]), [["Pendientes de revisión", 1]]);

  const items: ReviewItem[] = [...pending.map((row): ReviewItem => ({ kind: "pending", noteId: row.id, title: row.title, folder: row.folder, targets: row.targets, touched: new Date(row.touched) }))];
  assert.equal(chooseReview(items).length, 1);
  assert.deepEqual(await asPerson(beto, (tx) => tx.execute<PendingRow>(pendingSql()).then((rows) => rows.filter((row) => row.title === "Citador"))), []);
});

const exec = (tx: Tx): Exec => (statement) => tx.execute(statement);

test("a command id is claimed once per person: a repeat, even one waiting on the first, reads its answer; another person's is their own (RC-97)", async () => {
  const id = randomUUID();
  const answer = { content: [{ type: "text" as const, text: "{\"line\":\"10:00 hola\"}" }] };
  const claim = (who: Person, tool = "append_diary") => asPerson(who, (tx) => claimCommand(exec(tx), "nodex", id, tool));

  // The first call claims and stores its answer in one transaction; a second call, started while the first is still
  // open, waits on the key and reads the answer the first committed.
  let open!: () => void;
  const claimed = new Promise<void>((resolve) => (open = resolve));
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => (finish = resolve));
  const first = asPerson(ana, async (tx) => {
    assert.equal(await claimCommand(exec(tx), "nodex", id, "append_diary"), null);
    open();
    await finished;
    await saveCommand(exec(tx), "nodex", id, answer);
  });
  await claimed;
  const waiting = claim(ana);
  finish();
  await first;
  assert.deepEqual(await waiting, { tool: "append_diary", result: JSON.stringify(answer) });
  assert.deepEqual(await claim(ana, "write_note"), { tool: "append_diary", result: JSON.stringify(answer) }, "the tool it ran with is answered");

  // Beto's id is his own: the same id claims afresh for him, and each reads only their own rows.
  assert.equal(await claim(beto), null);
  const mine = (who: Person) => asPerson(who, (tx) => tx.execute<{ user_id: string }>(sql`select user_id from nodex.mcp_commands where command_id = ${id}`).then((rows) => rows.map((row) => row.user_id)));
  assert.deepEqual(await mine(ana), [ana.id]);
  assert.deepEqual(await mine(beto), [beto.id]);

  // No column but the answer is ever rewritten, and nobody reaches another person's row.
  await asPerson(beto, (tx) => tx.execute(sql`update nodex.mcp_commands set result = 'robado'`));
  await asPerson(beto, (tx) => tx.execute(sql`delete from nodex.mcp_commands`));
  assert.deepEqual(await db`select result from nodex.mcp_commands where user_id = ${ana.id} and command_id = ${id}`.then((rows) => rows.map((row) => row.result)), [JSON.stringify(answer)]);
  await assert.rejects(asPerson(beto, (tx) => tx.execute(sql`insert into nodex.mcp_commands (user_id, command_id, tool) values (${ana.id}, ${randomUUID()}, 'x')`)), denied);
  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`update nodex.mcp_commands set tool = 'x'`)), denied);
});

test("a person's commands are kept 30 days and pruned by their next claim (RC-97)", async () => {
  const kept = randomUUID();
  const old = randomUUID();
  await db`insert into nodex.mcp_commands (user_id, command_id, tool, result, created_at)
    values (${ana.id}, ${kept}, 'append_diary', '{}', now() - interval '29 days'), (${ana.id}, ${old}, 'append_diary', '{}', now() - interval '31 days'),
           (${beto.id}, ${old}, 'append_diary', '{}', now() - interval '31 days')`;
  assert.equal(await asPerson(ana, (tx) => claimCommand(exec(tx), "nodex", randomUUID(), "append_diary")), null);
  const left = await db`select user_id, command_id from nodex.mcp_commands where command_id in (${kept}, ${old})`;
  assert.deepEqual(left.map((row) => [row.user_id, row.command_id]).sort(), [[ana.id, kept], [beto.id, old]].sort());
});
