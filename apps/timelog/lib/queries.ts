import "server-only";

import { sql } from "drizzle-orm";

import { BROWSER_PROCESSES } from "@/lib/app-names";
import type { Block, NewBlock } from "@/lib/blocks";
import { EDITOR_PROCESSES } from "@/lib/vscode-project";
import { withTimeDb, type Transaction } from "@/lib/session";

export type AppTime = { app: string; seconds: number };
export type DayTotal = { day: string; seconds: number };
export type SiteTime = { host: string; seconds: number };
// One day's Claude time by where it was spent: the CLI, claude.ai in a browser, the desktop app.
export type ClaudeDay = { day: string; code: number; web: number; desktop: number };
export type WindowTime = { app: string; title: string; seconds: number };
export type PageTime = { host: string; url: string; title: string; seconds: number };
// A Claude Code session on the days asked: its project folder as Claude Code named it, the first and last message, the seconds.
export type ClaudeSessionTime = { session: string; project: string; first: Date; last: Date; seconds: number };
export type DeviceTime = { device: string; seconds: number };
// A read runs in the transaction it is handed, or settles one of its own; a screen hands one to all its reads.
function within<T>(tx: Transaction | undefined, read: (tx: Transaction) => Promise<T>): Promise<T> {
  return tx ? read(tx) : withTimeDb(read);
}

export type DayApp = { day: string; app: string; seconds: number };

// Every device added: one app on two PCs is one row. Longest first, then by name.
export async function appsBetween(from: string, to: string, tx?: Transaction): Promise<AppTime[]> {
  const rows = await within(tx, (tx) =>
    tx.execute<{ app: string; seconds: number }>(sql`
      select app, sum(seconds)::int as seconds
        from timelog.app_seconds
       where day between ${from}::date and ${to}::date
       group by app
       order by seconds desc, app`),
  );
  return [...rows];
}

// Each device's total in the range, longest first. Two PCs on at once add up in every other total here.
export async function devicesBetween(from: string, to: string, tx?: Transaction): Promise<DeviceTime[]> {
  const rows = await within(tx, (tx) =>
    tx.execute<DeviceTime>(sql`
      select device, sum(seconds)::int as seconds
        from timelog.app_seconds
       where day between ${from}::date and ${to}::date
       group by device
       order by seconds desc, device`),
  );
  return [...rows];
}

// Each day's total in the range; a day with nothing is absent.
export async function dayTotals(from: string, to: string, tx?: Transaction): Promise<DayTotal[]> {
  const rows = await within(tx, (tx) =>
    tx.execute<{ day: string; seconds: number }>(sql`
      select to_char(day, 'YYYY-MM-DD') as day, sum(seconds)::int as seconds
        from timelog.app_seconds
       where day between ${from}::date and ${to}::date
       group by day
       order by day`),
  );
  return [...rows];
}

// Every device added, longest first, then by name. Hostnames only (RT-13).
export async function sitesBetween(from: string, to: string, tx?: Transaction): Promise<SiteTime[]> {
  const rows = await within(tx, (tx) =>
    tx.execute<{ host: string; seconds: number }>(sql`
      select host, sum(seconds)::int as seconds
        from timelog.site_seconds
       where day between ${from}::date and ${to}::date
       group by host
       order by seconds desc, host`),
  );
  return [...rows];
}

// The days of the range any upload reached, in whichever table it landed: a day with only Claude Code sessions or sites
// still arrived. One statement.
export async function uploadedDays(from: string, to: string, tx?: Transaction): Promise<string[]> {
  const rows = await within(tx, (tx) =>
    tx.execute<{ day: string }>(sql`
      select distinct to_char(day, 'YYYY-MM-DD') as day
        from (
          select day from timelog.app_seconds where day between ${from}::date and ${to}::date
          union all select day from timelog.site_seconds where day between ${from}::date and ${to}::date
          union all select day from timelog.window_seconds where day between ${from}::date and ${to}::date
          union all select day from timelog.page_seconds where day between ${from}::date and ${to}::date
          union all select day from timelog.claude_code_seconds where day between ${from}::date and ${to}::date
          union all select day from timelog.claude_sessions where day between ${from}::date and ${to}::date
        ) reached
       order by day`),
  );
  return rows.map((row) => row.day);
}

// Claude's time per day (RT-14, RT-24): Claude Code, claude.ai in the browser and the desktop app (a process named
// Claude), one statement. A day with none of the three is absent.
export async function claudeBetween(from: string, to: string, tx?: Transaction): Promise<ClaudeDay[]> {
  const rows = await within(tx, (tx) =>
    tx.execute<ClaudeDay>(sql`
      select to_char(day, 'YYYY-MM-DD') as day, sum(code)::int as code, sum(web)::int as web, sum(desktop)::int as desktop
        from (
          select day, seconds as code, 0 as web, 0 as desktop from timelog.claude_code_seconds
           where day between ${from}::date and ${to}::date
          union all
          select day, 0, seconds, 0 from timelog.site_seconds
           where host = 'claude.ai' and day between ${from}::date and ${to}::date
          union all
          select day, 0, 0, seconds from timelog.app_seconds
           where lower(regexp_replace(app, '[.]exe$', '', 'i')) = 'claude' and day between ${from}::date and ${to}::date
        ) parts
       group by day
       order by day`),
  );
  return [...rows];
}

const processName = sql`lower(regexp_replace(trim(app), '[.]exe$', '', 'i'))`;
const listOf = (names: string[]) => sql.join(names.map((name) => sql`${name}`), sql`, `);

// Window titles inside apps, every device added (RT-18). Longest first. A browser's are left out whatever the row says:
// the server stopped keeping them (RT-16) but older uploads may still hold some.
export async function windowsBetween(from: string, to: string, tx?: Transaction): Promise<WindowTime[]> {
  const rows = await within(tx, (tx) =>
    tx.execute<WindowTime>(sql`
      select app, title, sum(seconds)::int as seconds
        from timelog.window_seconds
       where day between ${from}::date and ${to}::date and ${processName} not in (${listOf(BROWSER_PROCESSES)})
       group by app, title
       order by seconds desc, app, title`),
  );
  return [...rows];
}

// Only the windows of VS Code-family editors (RT-23), for a range too long to read every window of.
export async function editorWindowsBetween(from: string, to: string, tx?: Transaction): Promise<WindowTime[]> {
  const rows = await within(tx, (tx) =>
    tx.execute<WindowTime>(sql`
      select app, title, sum(seconds)::int as seconds
        from timelog.window_seconds
       where day between ${from}::date and ${to}::date and ${processName} in (${listOf(EDITOR_PROCESSES)})
       group by app, title
       order by seconds desc, app, title`),
  );
  return [...rows];
}

// Pages, every device added (RT-18). Longest first.
export async function pagesBetween(from: string, to: string, tx?: Transaction): Promise<PageTime[]> {
  const rows = await within(tx, (tx) =>
    tx.execute<PageTime>(sql`
      select host, url, title, sum(seconds)::int as seconds
        from timelog.page_seconds
       where day between ${from}::date and ${to}::date
       group by host, url, title
       order by seconds desc, url, title`),
  );
  return [...rows];
}

// Claude Code sessions that worked in the range (RT-19): a session over two devices or two days is one row.
export async function claudeSessionsBetween(from: string, to: string, tx?: Transaction): Promise<ClaudeSessionTime[]> {
  const rows = await within(tx, (tx) =>
    tx.execute<{ session: string; project: string; first: string; last: string; seconds: number }>(sql`
      select session, min(project) as project, min(first_at) as first, max(last_at) as last, sum(seconds)::int as seconds
        from timelog.claude_sessions
       where day between ${from}::date and ${to}::date
       group by session
       order by seconds desc, session`),
  );
  return rows.map((row) => ({ ...row, first: new Date(row.first), last: new Date(row.last) }));
}

// The blocks Nexus logged in the range (RT-37), in the order they started.
export async function blocksBetween(from: string, to: string, tx?: Transaction): Promise<Block[]> {
  const rows = await within(tx, (tx) =>
    tx.execute<Omit<Block, "startedAt"> & { startedAt: string }>(sql`
      select id, to_char(day, 'YYYY-MM-DD') as day, kind, title, started_at as "startedAt", seconds, tracked_seconds as tracked, project
        from timelog.time_blocks
       where day between ${from}::date and ${to}::date
       order by started_at, id`),
  );
  return rows.map((row) => ({ ...row, startedAt: new Date(row.startedAt) }));
}

// The person is `auth.uid()`, the column's default: the insert policy refuses any other.
export async function insertBlock(block: NewBlock, tx?: Transaction): Promise<string> {
  const [row] = await within(tx, (tx) =>
    tx.execute<{ id: string }>(sql`
      insert into timelog.time_blocks (kind, title, started_at, day, seconds, tracked_seconds, project)
      values (${block.kind}, ${block.title}, ${block.startedAt.toISOString()}, ${block.day}::date, ${block.seconds}, ${block.tracked}, ${block.project})
      returning id`),
  );
  return row.id;
}

// Each day's apps over a range, for the export's top app. Rows per day, not a day's whole list at a time.
export async function appsByDay(from: string, to: string, tx?: Transaction): Promise<DayApp[]> {
  const rows = await within(tx, (tx) =>
    tx.execute<DayApp>(sql`
      select to_char(day, 'YYYY-MM-DD') as day, app, sum(seconds)::int as seconds
        from timelog.app_seconds
       where day between ${from}::date and ${to}::date
       group by day, app
       order by day, seconds desc, app`),
  );
  return [...rows];
}

export type UploadSpan = { firstDay: string | null; lastReceived: Date | null; hasSites: boolean; hasClaudeCode: boolean };

// The first day ever uploaded, the moment of the last upload, and whether sites or Claude Code ever arrived,
// in one statement.
export async function uploadSpan(tx?: Transaction): Promise<UploadSpan> {
  const rows = await within(tx, (tx) =>
    tx.execute<{ first_day: string | null; last_received: string | null; has_sites: boolean; has_claude: boolean }>(sql`
      select to_char(min(day), 'YYYY-MM-DD') as first_day, max(received_at) as last_received,
             exists (select 1 from timelog.site_seconds) as has_sites,
             exists (select 1 from timelog.claude_code_seconds) as has_claude
        from timelog.app_seconds`),
  );
  const row = rows[0];
  return {
    firstDay: row?.first_day ?? null,
    lastReceived: row?.last_received ? new Date(row.last_received) : null,
    hasSites: row?.has_sites ?? false,
    hasClaudeCode: row?.has_claude ?? false,
  };
}

type KeyRow = { id: string; name: string; lastUsedAt: Date | null; revoked: boolean };

export async function listKeys(): Promise<KeyRow[]> {
  const rows = await withTimeDb((tx) =>
    tx.execute<{ id: string; name: string; last_used_at: string | null; revoked_at: string | null }>(sql`
      select id, name, last_used_at, revoked_at
        from timelog.access_keys
       order by revoked_at is not null, created_at desc`),
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    lastUsedAt: row.last_used_at ? new Date(row.last_used_at) : null,
    revoked: row.revoked_at !== null,
  }));
}
