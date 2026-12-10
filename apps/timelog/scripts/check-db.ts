// Drives TimeLog's tables on the local stack (RNT-01, RNT-02, RT-02, RT-36): every claim here is a
// statement run, never read off the migration.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { claimCommand, saveCommand } from "@repo/mcp-commands";
import { withSettledTransaction } from "@repo/supabase-auth/settled-transaction";

import { BROWSER_PROCESSES } from "../lib/app-names";
import { fingerprint, mintKey } from "../lib/key-format";

const db = postgres(process.env.DATABASE_URL!, { prepare: false, max: 2, onnotice: () => {} });
const orm = drizzle(db);
type Tx = Parameters<Parameters<typeof orm.transaction>[0]>[0];

type Person = { id: string; key: string; hash: Buffer };
let ana: Person;
let beto: Person;
const day = "2026-10-20";

async function person(): Promise<Person> {
  const id = randomUUID();
  await db`insert into auth.users (id, email, aud, role) values (${id}, ${`${id}@example.invalid`}, 'authenticated', 'authenticated')`;
  const { key, hash, hint } = mintKey();
  await db`insert into timelog.access_keys (user_id, name, key_hash, hint) values (${id}, 'pc', ${hash}, ${hint})`;
  return { id, key, hash };
}

const upload = (who: Person, device: string, days: unknown) =>
  db<{ written: number | null }[]>`select timelog.replace_days(${who.hash}, ${device}, ${JSON.stringify(days)}::jsonb) as written`.then(
    (rows) => rows[0].written,
  );

const appsOf = (who: Person, on: string) =>
  db<{ app: string; seconds: number }[]>`
    select app, seconds from timelog.app_seconds where user_id = ${who.id} and day = ${on} order by app collate "C"`.then((rows) => [...rows]);

// As `authenticated` with `who`'s claims, through the very settle `lib/session.ts` uses.
function asPerson<T>(who: Person, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const claims = { sub: who.id, role: "authenticated", aud: "authenticated" };
  return withSettledTransaction<Tx, T>(
    { claims },
    "check-db",
    "timelog, public",
    (cb) => orm.transaction(cb),
    (tx, statement) => tx.execute(statement),
    fn,
  );
}

// drizzle wraps the driver's error; the refusal is its cause.
const denied = (error: unknown) => /permission denied/.test(String((error as { cause?: Error }).cause?.message));

before(async () => {
  ana = await person();
  beto = await person();
});

after(async () => {
  await db`delete from auth.users where id in ${db([ana.id, beto.id])}`;
  await db.end();
});

test("an upload writes each app's seconds and a second one replaces the day whole (RT-02)", async () => {
  assert.equal(await upload(ana, "pc", [{ day, apps: [{ app: "Code.exe", seconds: 3600 }, { app: "chrome.exe", seconds: 60 }] }]), 2);
  assert.deepEqual(await appsOf(ana, day), [{ app: "Code.exe", seconds: 3600 }, { app: "chrome.exe", seconds: 60 }]);

  assert.equal(await upload(ana, "pc", [{ day, apps: [{ app: "Code.exe", seconds: 4000 }] }]), 1);
  assert.deepEqual(await appsOf(ana, day), [{ app: "Code.exe", seconds: 4000 }]);
});

test("a day with no apps empties it; another device's day stays", async () => {
  await upload(ana, "laptop", [{ day, apps: [{ app: "zoom.exe", seconds: 120 }] }]);
  assert.equal(await upload(ana, "pc", [{ day, apps: [] }]), 0);
  assert.deepEqual(await appsOf(ana, day), [{ app: "zoom.exe", seconds: 120 }]);
});

test("a bad row rolls the whole upload back (RNT-02)", async () => {
  const before = await appsOf(ana, day);
  await assert.rejects(upload(ana, "laptop", [{ day, apps: [{ app: "a", seconds: 0 }] }]));
  assert.deepEqual(await appsOf(ana, day), before);
});

test("an unknown or revoked key writes nothing and stamps nothing (RT-36)", async () => {
  const stranger = { ...ana, hash: fingerprint(mintKey().key) };
  assert.equal(await upload(stranger, "pc", [{ day: "2026-10-21", apps: [{ app: "x", seconds: 5 }] }]), null);

  await db`update timelog.access_keys set revoked_at = now() where user_id = ${beto.id}`;
  assert.equal(await upload(beto, "pc", [{ day, apps: [{ app: "x", seconds: 5 }] }]), null);
  assert.deepEqual(await appsOf(beto, day), []);
  assert.deepEqual(await db`select user_id from timelog.person_for_key(${beto.hash})`.then((rows) => [...rows]), []);
});

test("a person reads their own app-days and none of another's (RNT-01)", async () => {
  await db`insert into timelog.app_seconds (user_id, device, day, app, seconds) values (${beto.id}, 'pc', ${day}, 'beto.exe', 9)`;
  const seen = await asPerson(ana, (tx) => tx.execute<{ user_id: string }>(sql`select distinct user_id from timelog.app_seconds`).then((rows) => rows.map((row) => row.user_id)));
  assert.deepEqual(seen, [ana.id]);
});

test("no API role writes an app-day, calls the upload or reads a key's hash", async () => {
  await assert.rejects(
    asPerson(ana, (tx) => tx.execute(sql`insert into timelog.app_seconds (user_id, device, day, app, seconds) values (${ana.id}, 'pc', ${day}, 'forged', 1)`)),
    denied,
  );
  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`select timelog.replace_days(${ana.hash}, 'pc', '[]'::jsonb)`)), denied);
  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`select key_hash from timelog.access_keys`)), denied);
  const names = await asPerson(ana, (tx) => tx.execute(sql`select name from timelog.access_keys`).then((rows) => rows.length));
  assert.equal(names, 1, "the person still lists their own keys");
});

const sitesOf = (who: Person, on: string) =>
  db<{ host: string; seconds: number }[]>`
    select host, seconds from timelog.site_seconds where user_id = ${who.id} and day = ${on} order by host collate "C"`.then((rows) => [...rows]);

const claudeOf = (who: Person, on: string) =>
  db<{ device: string; seconds: number }[]>`
    select device, seconds from timelog.claude_code_seconds where user_id = ${who.id} and day = ${on} order by device collate "C"`.then((rows) => [...rows]);

test("an upload carries sites and Claude Code's seconds, and a second one replaces them whole (RT-13, RT-14)", async () => {
  const on = "2026-10-22";
  const sent = [{ day: on, apps: [{ app: "chrome.exe", seconds: 900 }], sites: [{ host: "claude.ai", seconds: 600 }, { host: "github.com", seconds: 120 }], claude_code_seconds: 1800 }];
  assert.equal(await upload(ana, "pc", sent), 4, "one app, two sites, one Claude Code row");
  assert.deepEqual(await sitesOf(ana, on), [{ host: "claude.ai", seconds: 600 }, { host: "github.com", seconds: 120 }]);
  assert.deepEqual(await claudeOf(ana, on), [{ device: "pc", seconds: 1800 }]);

  assert.equal(await upload(ana, "pc", [{ day: on, apps: [], sites: [{ host: "claude.ai", seconds: 30 }], claude_code_seconds: 60 }]), 2);
  assert.deepEqual(await sitesOf(ana, on), [{ host: "claude.ai", seconds: 30 }]);
  assert.deepEqual(await claudeOf(ana, on), [{ device: "pc", seconds: 60 }]);
});

test("an old payload with no sites or Claude Code leaves what the server has; named and empty clears it (RT-13, RT-14)", async () => {
  const on = "2026-10-22";
  assert.equal(await upload(ana, "pc", [{ day: on, apps: [{ app: "Code.exe", seconds: 5 }] }]), 1);
  assert.deepEqual(await sitesOf(ana, on), [{ host: "claude.ai", seconds: 30 }], "sites untouched");
  assert.deepEqual(await claudeOf(ana, on), [{ device: "pc", seconds: 60 }], "Claude Code untouched");

  assert.equal(await upload(ana, "pc", [{ day: on, apps: [], sites: [], claude_code_seconds: 0 }]), 0);
  assert.deepEqual(await sitesOf(ana, on), []);
  assert.deepEqual(await claudeOf(ana, on), [], "a zero is no row");
});

test("another device's sites and Claude Code day stay when this device replaces its own", async () => {
  const on = "2026-10-23";
  await upload(ana, "pc", [{ day: on, apps: [], sites: [{ host: "a.com", seconds: 9 }], claude_code_seconds: 90 }]);
  await upload(ana, "laptop", [{ day: on, apps: [], sites: [{ host: "b.com", seconds: 8 }], claude_code_seconds: 80 }]);
  await upload(ana, "pc", [{ day: on, apps: [], sites: [], claude_code_seconds: 0 }]);
  assert.deepEqual(await sitesOf(ana, on), [{ host: "b.com", seconds: 8 }]);
  assert.deepEqual(await claudeOf(ana, on), [{ device: "laptop", seconds: 80 }]);
});

test("a site that is no hostname rolls the whole upload back (RNT-02)", async () => {
  const on = "2026-10-24";
  await upload(ana, "pc", [{ day: on, apps: [{ app: "keep.exe", seconds: 7 }] }]);
  await assert.rejects(upload(ana, "pc", [{ day: on, apps: [{ app: "other.exe", seconds: 7 }], sites: [{ host: "github.com/path?q=1", seconds: 5 }] }]));
  assert.deepEqual(await appsOf(ana, on), [{ app: "keep.exe", seconds: 7 }]);
});

test("a revoked or unknown key writes no site and no Claude Code day (RT-36)", async () => {
  const on = "2026-10-25";
  const stranger = { ...ana, hash: fingerprint(mintKey().key) };
  assert.equal(await upload(stranger, "pc", [{ day: on, apps: [], sites: [{ host: "x.com", seconds: 5 }], claude_code_seconds: 5 }]), null);
  assert.equal(await upload(beto, "pc", [{ day: on, apps: [], sites: [{ host: "x.com", seconds: 5 }], claude_code_seconds: 5 }]), null);
  assert.deepEqual(await sitesOf(beto, on), []);
  assert.deepEqual(await claudeOf(beto, on), []);
});

test("a person reads their own sites and Claude Code days and none of another's; no API role writes them (RNT-01)", async () => {
  const on = "2026-10-26";
  await db`insert into timelog.site_seconds (user_id, device, day, host, seconds) values (${beto.id}, 'pc', ${on}, 'beto.dev', 9), (${ana.id}, 'pc', ${on}, 'ana.dev', 9)`;
  await db`insert into timelog.claude_code_seconds (user_id, device, day, seconds) values (${beto.id}, 'pc', ${on}, 9), (${ana.id}, 'pc', ${on}, 9)`;
  const seen = (table: "site_seconds" | "claude_code_seconds") =>
    asPerson(ana, (tx) => tx.execute<{ user_id: string }>(sql`select distinct user_id from ${sql.identifier("timelog")}.${sql.identifier(table)}`).then((rows) => rows.map((row) => row.user_id)));
  assert.deepEqual(await seen("site_seconds"), [ana.id]);
  assert.deepEqual(await seen("claude_code_seconds"), [ana.id]);

  await assert.rejects(
    asPerson(ana, (tx) => tx.execute(sql`insert into timelog.site_seconds (user_id, device, day, host, seconds) values (${ana.id}, 'pc', ${on}, 'forged.dev', 1)`)),
    denied,
  );
  await assert.rejects(
    asPerson(ana, (tx) => tx.execute(sql`insert into timelog.claude_code_seconds (user_id, device, day, seconds) values (${ana.id}, 'laptop', ${on}, 1)`)),
    denied,
  );
  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`delete from timelog.site_seconds`)), denied);
});

const rowsOf = <T extends object>(table: string, who: Person, on: string, order: string) =>
  db
    .unsafe(`select * from timelog.${table} where user_id = $1 and day = $2 order by ${order} collate "C"`, [who.id, on])
    .then((rows) => rows.map((row) => Object.fromEntries(Object.entries(row).filter(([name]) => name !== "user_id" && name !== "received_at")) as T));

test("windows, pages and sessions are written whole per device-day and left alone when a day does not name them (RT-18, RT-19)", async () => {
  const on = "2026-10-27";
  const sent = {
    day: on,
    apps: [],
    windows: [{ app: "Code.exe", title: "shelf - VS Code", seconds: 600 }],
    pages: [{ host: "github.com", url: "https://github.com/WAB-Studio/shelf", title: "shelf", seconds: 120 }],
    claude_sessions: [{ session: "abc", project: "-home-me-projects-shelf", first: "2026-10-27T14:00:00Z", last: "2026-10-27T14:30:00Z", seconds: 900 }],
  };
  assert.equal(await upload(ana, "pc", [sent]), 3);
  assert.deepEqual(await rowsOf("window_seconds", ana, on, "title"), [{ device: "pc", day: on, app: "Code.exe", title: "shelf - VS Code", seconds: 600 }]);
  assert.equal((await rowsOf<{ url: string }>("page_seconds", ana, on, "url"))[0].url, "https://github.com/WAB-Studio/shelf");
  const [session] = await rowsOf<{ session: string; project: string; seconds: number; first_at: Date }>("claude_sessions", ana, on, "session");
  assert.deepEqual([session.session, session.project, session.seconds, new Date(session.first_at).toISOString()], ["abc", "-home-me-projects-shelf", 900, "2026-10-27T14:00:00.000Z"]);

  assert.equal(await upload(ana, "pc", [{ day: on, apps: [{ app: "x.exe", seconds: 1 }] }]), 1, "an old payload touches none of them");
  assert.equal((await rowsOf("window_seconds", ana, on, "title")).length, 1);
  assert.equal((await rowsOf("page_seconds", ana, on, "url")).length, 1);
  assert.equal((await rowsOf("claude_sessions", ana, on, "session")).length, 1);

  assert.equal(await upload(ana, "pc", [{ day: on, apps: [], windows: [], pages: [], claude_sessions: [] }]), 0);
  for (const table of ["window_seconds", "page_seconds", "claude_sessions"]) assert.deepEqual(await rowsOf(table, ana, on, "device"), [], table);
});

test("a page with a query or a session ending before it starts rolls the whole upload back (RNT-02)", async () => {
  const on = "2026-10-28";
  await upload(ana, "pc", [{ day: on, apps: [{ app: "keep.exe", seconds: 7 }] }]);
  await assert.rejects(upload(ana, "pc", [{ day: on, apps: [{ app: "other.exe", seconds: 7 }], pages: [{ host: "a.com", url: "https://a.com/x?token=1", title: "", seconds: 5 }] }]));
  assert.deepEqual(await appsOf(ana, on), [{ app: "keep.exe", seconds: 7 }]);
});

test("a person reads their own windows, pages and sessions and none of another's; no API role writes them (RNT-01)", async () => {
  const on = "2026-10-29";
  await db`insert into timelog.window_seconds (user_id, device, day, app, title, seconds) values (${beto.id}, 'pc', ${on}, 'a', 'b', 9), (${ana.id}, 'pc', ${on}, 'a', 'b', 9)`;
  await db`insert into timelog.page_seconds (user_id, device, day, host, url, title, seconds) values (${beto.id}, 'pc', ${on}, 'a.com', 'https://a.com/', '', 9), (${ana.id}, 'pc', ${on}, 'a.com', 'https://a.com/', '', 9)`;
  await db`insert into timelog.claude_sessions (user_id, device, day, session, project, first_at, last_at, seconds) values (${beto.id}, 'pc', ${on}, 's', 'p', now(), now(), 9), (${ana.id}, 'pc', ${on}, 's', 'p', now(), now(), 9)`;
  for (const table of ["window_seconds", "page_seconds", "claude_sessions"]) {
    const seen = await asPerson(ana, (tx) => tx.execute<{ user_id: string }>(sql`select distinct user_id from ${sql.identifier("timelog")}.${sql.identifier(table)}`).then((rows) => rows.map((row) => row.user_id)));
    assert.deepEqual(seen, [ana.id], table);
    await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`delete from ${sql.identifier("timelog")}.${sql.identifier(table)}`)), denied, table);
  }
  await assert.rejects(
    asPerson(ana, (tx) => tx.execute(sql`insert into timelog.window_seconds (user_id, device, day, app, title, seconds) values (${ana.id}, 'pc', ${on}, 'forged', 't', 1)`)),
    denied,
  );
});

test("the read predicate leaves out a browser\'s stored window rows, however the process was spelt (RT-16)", async () => {
  const on = "2026-10-31";
  const apps = ["Code.exe", "chrome.exe", "Chrome.EXE", " msedge.exe", "firefox", "chromeless.exe"];
  for (const [index, app] of apps.entries()) {
    await db`insert into timelog.window_seconds (user_id, device, day, app, title, seconds) values (${ana.id}, 'pc', ${on}, ${app}, ${`t${index}`}, 9)`;
  }
  const names = sql.join(BROWSER_PROCESSES.map((name) => sql`${name}`), sql`, `);
  const kept = await asPerson(ana, (tx) =>
    tx.execute<{ app: string }>(sql`
      select app from timelog.window_seconds
       where day = ${on}::date and lower(regexp_replace(trim(app), '[.]exe$', '', 'i')) not in (${names})
       order by app`).then((rows) => rows.map((row) => row.app)),
  );
  assert.deepEqual(kept, ["chromeless.exe", "Code.exe"]);
});

const causeOf = (error: unknown) => String((error as { cause?: Error }).cause?.message);

test("a page address with credentials is refused by the table itself (RT-18)", async () => {
  const on = "2026-10-30";
  await assert.rejects(
    db`insert into timelog.page_seconds (user_id, device, day, host, url, title, seconds) values (${ana.id}, 'pc', ${on}, 'github.com', 'https://user:pass@github.com/x', '', 5)`,
    /page_seconds_url_no_credentials/,
  );
  await db`insert into timelog.page_seconds (user_id, device, day, host, url, title, seconds) values (${ana.id}, 'pc', ${on}, 'medium.com', 'https://medium.com/@user', '', 5)`;
  await assert.rejects(
    upload(ana, "pc", [{ day: on, apps: [], pages: [{ host: "github.com", url: "https://user@github.com/x", title: "", seconds: 5 }] }]),
    /page_seconds_url_no_credentials/,
  );
});

test("a person cannot add a key for, or revoke a key of, another (RNT-01)", async () => {
  const forged = mintKey();
  await assert.rejects(
    asPerson(ana, (tx) => tx.execute(sql`insert into timelog.access_keys (user_id, name, key_hash, hint) values (${beto.id}, 'forged', ${forged.hash}, ${forged.hint})`)),
    (error) => /row-level security/.test(causeOf(error)),
  );
  const own = mintKey();
  await asPerson(ana, (tx) => tx.execute(sql`insert into timelog.access_keys (user_id, name, key_hash, hint) values (${ana.id}, 'second', ${own.hash}, ${own.hint})`));

  const theirs = mintKey();
  await db`insert into timelog.access_keys (user_id, name, key_hash, hint) values (${beto.id}, 'live', ${theirs.hash}, ${theirs.hint})`;
  const revoked = await asPerson(ana, (tx) => tx.execute(sql`update timelog.access_keys set revoked_at = now() where user_id = ${beto.id} returning id`).then((rows) => rows.length));
  assert.equal(revoked, 0, "another person's key is untouched");
  const [untouched] = await db`select revoked_at from timelog.access_keys where user_id = ${beto.id} and name = 'live'`;
  assert.equal(untouched.revoked_at, null);
});

test("a person reads no allowed email, and anon reads no table of the app (RNT-01)", async () => {
  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`select email from timelog.allowed_emails`)), denied);
  for (const table of ["access_keys", "allowed_emails", "app_seconds", "site_seconds", "claude_code_seconds", "window_seconds", "page_seconds", "claude_sessions", "time_blocks", "mcp_commands"]) {
    await assert.rejects(
      db.begin(async (tx) => {
        await tx`set local role anon`;
        await tx.unsafe(`select 1 from timelog.${table} limit 1`);
      }),
      /permission denied/,
      table,
    );
  }
});

test("an upload under a verified session writes that person's days alone, and no API role can name a person (RT-02, RNT-01)", async () => {
  const on = "2026-10-25";
  const uploadFor = (who: Person, days: unknown) =>
    db<{ written: number }[]>`select timelog.replace_days_for(${who.id}, 'nexus', ${JSON.stringify(days)}::jsonb) as written`.then((rows) => rows[0].written);

  assert.equal(await uploadFor(ana, [{ day: on, apps: [{ app: "Nexus.exe", seconds: 30 }, { app: "Code.exe", seconds: 60 }] }]), 2);
  assert.equal(await uploadFor(ana, [{ day: on, apps: [{ app: "Nexus.exe", seconds: 90 }] }]), 1);
  assert.deepEqual(await appsOf(ana, on), [{ app: "Nexus.exe", seconds: 90 }]);
  assert.deepEqual(await appsOf(beto, on), []);

  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`select timelog.replace_days_for(${beto.id}, 'pc', '[]'::jsonb)`)), denied);
});

test("a person logs and reads their own blocks alone, by title, never more tracked than the block lasted (RT-37, RNT-01)", async () => {
  const insert = (tracked: number) =>
    sql`insert into timelog.time_blocks (kind, title, started_at, day, seconds, tracked_seconds) values ('meeting', 'Sync', now(), '2026-10-26', 600, ${tracked})`;
  await asPerson(ana, (tx) => tx.execute(insert(400)));
  await assert.rejects(asPerson(ana, (tx) => tx.execute(insert(700))), (error) => /time_blocks_tracked_range/.test(causeOf(error)));
  await assert.rejects(
    asPerson(ana, (tx) => tx.execute(sql`insert into timelog.time_blocks (user_id, kind, title, started_at, day, seconds) values (${beto.id}, 'study', 'x', now(), '2026-10-26', 60)`)),
    denied,
  );
  const seen = (who: Person) => asPerson(who, (tx) => tx.execute<{ title: string }>(sql`select title from timelog.time_blocks`)).then((rows) => rows.map((row) => row.title));
  assert.deepEqual(await seen(ana), ["Sync"]);
  assert.deepEqual(await seen(beto), []);
  await assert.rejects(asPerson(ana, (tx) => tx.execute(sql`update timelog.time_blocks set seconds = 1`)), denied);
});

test("a command id is claimed once per person and answers its first result after (RT-37)", async () => {
  const commandId = randomUUID();
  const claim = (who: Person) => asPerson(who, (tx) => claimCommand((statement) => tx.execute(statement), "timelog", commandId, "log_block"));
  const answer = { content: [{ type: "text" as const, text: "{}" }] };
  await asPerson(ana, async (tx) => {
    const exec = (statement: Parameters<typeof tx.execute>[0]) => tx.execute(statement);
    assert.equal(await claimCommand(exec, "timelog", commandId, "log_block"), null);
    await saveCommand(exec, "timelog", commandId, answer);
  });
  assert.deepEqual(await claim(ana), { tool: "log_block", result: JSON.stringify(answer) });
  assert.equal(await claim(beto), null);
});
