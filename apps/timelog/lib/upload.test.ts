import assert from "node:assert/strict";
import { test } from "node:test";

import { MAX_DAYS, uploadSchema } from "./upload";
import { addDays } from "./zone";

const today = "2026-10-28";
const parse = (body: unknown) => uploadSchema(today).safeParse(body);
const day = (on: string, apps: { app: string; seconds: number }[] = [{ app: "Code.exe", seconds: 3600 }]) => ({ day: on, apps });

test("an upload of app seconds per day passes, trimmed", () => {
  const result = parse({ device: " PC-WILSON ", days: [day(today, [{ app: " chrome.exe ", seconds: 60 }])] });
  assert.ok(result.success);
  assert.equal(result.data.device, "PC-WILSON");
  assert.equal(result.data.days[0].apps[0].app, "chrome.exe");
});

test("a day with no apps passes: it empties that day (RT-02)", () => {
  assert.ok(parse({ device: "pc", days: [day(today, [])] }).success);
});

test("an unknown top-level field is refused", () => {
  assert.equal(parse({ device: "pc", days: [day(today)], titles: ["secreto"] }).success, false);
  assert.equal(parse({ device: "pc", days: [{ ...day(today), title: "x" }] }).success, true, "a day's extra key is stripped, never stored");
});

test("seconds are whole, positive and at most a day", () => {
  for (const seconds of [0, -1, 1.5, 86_401]) {
    assert.equal(parse({ device: "pc", days: [day(today, [{ app: "a", seconds }])] }).success, false, String(seconds));
  }
});

test("a day's apps add up to a day at most, and no app twice", () => {
  assert.equal(parse({ device: "pc", days: [day(today, [{ app: "a", seconds: 50_000 }, { app: "b", seconds: 40_000 }])] }).success, false);
  assert.equal(parse({ device: "pc", days: [day(today, [{ app: "a", seconds: 1 }, { app: "a", seconds: 2 }])] }).success, false);
});

test("a day must be real, not twice, and not after tomorrow", () => {
  assert.equal(parse({ device: "pc", days: [day("2026-02-30")] }).success, false);
  assert.equal(parse({ device: "pc", days: [day(today), day(today)] }).success, false);
  assert.ok(parse({ device: "pc", days: [day("2026-10-29")] }).success, "a PC ahead of Bogotá");
  assert.equal(parse({ device: "pc", days: [day("2026-10-30")] }).success, false);
});

test("between one and MAX_DAYS days", () => {
  const days = (count: number) => Array.from({ length: count }, (_, index) => day(addDays(today, -index)));
  assert.equal(parse({ device: "pc", days: [] }).success, false);
  assert.ok(parse({ device: "pc", days: days(MAX_DAYS) }).success);
  assert.equal(parse({ device: "pc", days: days(MAX_DAYS + 1) }).success, false);
});

test("a name with a control character is refused before Postgres sees it", () => {
  const upload = { device: "PC", days: [{ day: "2026-10-28", apps: [{ app: "a\u0000b", seconds: 60 }] }] };
  assert.equal(uploadSchema("2026-10-28").safeParse(upload).success, false);
});

test("sites by hostname and Claude Code's seconds ride along, and an old payload without them still passes (RT-13, RT-14)", () => {
  const withBoth = parse({
    device: "pc",
    days: [{ ...day(today), sites: [{ host: "claude.ai", seconds: 600 }, { host: "github.com", seconds: 60 }], claude_code_seconds: 1800 }],
  });
  assert.ok(withBoth.success);
  assert.equal(withBoth.data.days[0].claude_code_seconds, 1800);
  const old = parse({ device: "pc", days: [day(today)] });
  assert.ok(old.success);
  assert.equal(old.data.days[0].sites, undefined, "left out stays left out: the server keeps what it has");
  assert.ok(parse({ device: "pc", days: [{ ...day(today), sites: [], claude_code_seconds: 0 }] }).success, "named and empty replaces with nothing");
});

test("a site is a hostname: a path, a query, a port, a scheme or capitals are refused (RT-13)", () => {
  for (const host of ["github.com/shelf", "github.com?x=1", "github.com:443", "https://github.com", "GitHub.com", "a b.com", "-x.com", "", "x".repeat(121)]) {
    assert.equal(parse({ device: "pc", days: [{ ...day(today), sites: [{ host, seconds: 5 }] }] }).success, false, host);
  }
  assert.ok(parse({ device: "pc", days: [{ ...day(today), sites: [{ host: "localhost", seconds: 5 }, { host: "xn--bcher-kva.example", seconds: 5 }] }] }).success);
});

test("a day's sites add up to a day at most, none twice; Claude Code is whole seconds within a day", () => {
  const sites = (rows: { host: string; seconds: number }[]) => parse({ device: "pc", days: [{ ...day(today), sites: rows }] }).success;
  assert.equal(sites([{ host: "a.com", seconds: 50_000 }, { host: "b.com", seconds: 40_000 }]), false);
  assert.equal(sites([{ host: "a.com", seconds: 1 }, { host: "a.com", seconds: 2 }]), false);
  for (const seconds of [-1, 1.5, 86_401]) {
    assert.equal(parse({ device: "pc", days: [{ ...day(today), claude_code_seconds: seconds }] }).success, false, String(seconds));
  }
});

const withDay = (extra: Record<string, unknown>) => parse({ device: "pc", days: [{ ...day(today), ...extra }] });

test("windows, pages and Claude Code sessions ride along and an old payload still passes (RT-18, RT-19)", () => {
  const result = withDay({
    windows: [{ app: "Code.exe", title: "shelf - VS Code", seconds: 600 }],
    pages: [{ host: "github.com", url: "https://github.com/WAB-Studio/shelf/pull/1", title: " PR 1 ", seconds: 60 }],
    claude_sessions: [{ session: "abc", project: "-home-me-projects-shelf", first: "2026-10-28T14:00:00Z", last: "2026-10-28T14:30:00Z", seconds: 900 }],
  });
  assert.ok(result.success);
  assert.equal(result.data.days[0].pages?.[0].title, "PR 1");
  assert.ok(parse({ device: "pc", days: [day(today)] }).success);
  assert.ok(withDay({ windows: [], pages: [], claude_sessions: [] }).success, "named and empty replaces with nothing");
});

test("a page is a bare address under its own host: a query, a fragment or another host are refused (RT-18)", () => {
  const page = (url: string, host = "github.com") => withDay({ pages: [{ host, url, title: "t", seconds: 5 }] }).success;
  assert.equal(page("https://github.com/a?token=SECRET"), false);
  assert.equal(page("https://github.com/a#x"), false);
  assert.equal(page("https://evil.com/a"), false);
  assert.equal(page("ftp://github.com/a"), false);
  assert.ok(page("https://www.github.com/a"), "www is the same host");
  assert.ok(page("http://localhost:3000/x", "localhost"));
  assert.equal(withDay({ pages: [{ host: "github.com", url: "https://github.com/a", title: "a\u0000b", seconds: 5 }] }).success, false);
});

test("windows and pages add up to a day at most, none twice; a session ends after it starts (RT-18, RT-19)", () => {
  const w = (title: string, seconds: number) => ({ app: "Code.exe", title, seconds });
  assert.equal(withDay({ windows: [w("a", 1), w("a", 2)] }).success, false);
  assert.equal(withDay({ windows: [w("a", 50_000), w("b", 40_000)] }).success, false);
  const s = (session: string, first: string, last: string) => ({ session, project: "p", first, last, seconds: 5 });
  assert.equal(withDay({ claude_sessions: [s("x", "2026-10-28T15:00:00Z", "2026-10-28T14:00:00Z")] }).success, false);
  assert.equal(withDay({ claude_sessions: [s("x", "2026-10-28T14:00:00Z", "2026-10-28T15:00:00Z"), s("x", "2026-10-28T14:00:00Z", "2026-10-28T15:00:00Z")] }).success, false);
  assert.equal(withDay({ claude_sessions: [s("x", "not a time", "2026-10-28T15:00:00Z")] }).success, false);
});

test("studyAid sessions ride along, distinct, ordered and at most a day (RT-37)", () => {
  const s = (session: string, seconds = 1200, first = "2026-10-28T14:00:00Z", last = "2026-10-28T14:30:00Z") => ({ session, course: "Cálculo I", first, last, seconds });
  assert.ok(withDay({ study_sessions: [s("a"), s("b")] }).success);
  assert.ok(withDay({ study_sessions: [] }).success, "named and empty replaces with nothing");
  assert.equal(withDay({ study_sessions: [s("a"), s("a")] }).success, false);
  assert.equal(withDay({ study_sessions: [s("a", 50_000), s("b", 40_000)] }).success, false);
  assert.equal(withDay({ study_sessions: [s("a", 5, "2026-10-28T15:00:00Z", "2026-10-28T14:00:00Z")] }).success, false);
  assert.equal(withDay({ study_sessions: [{ ...s("a"), course: "a\u0007b" }] }).success, false);
});

test("a day before the log could begin is refused, the earliest day passes", () => {
  assert.equal(parse({ device: "pc", days: [day("1900-01-01")] }).success, false);
  assert.equal(parse({ device: "pc", days: [day("2019-12-31")] }).success, false);
  assert.equal(parse({ device: "pc", days: [day("2020-01-01")] }).success, true);
});

test("a page address with credentials is refused, a bare one passes (RT-18)", () => {
  const page = (url: string) => ({ ...day(today), pages: [{ host: "github.com", url, title: "t", seconds: 5 }] });
  assert.equal(parse({ device: "pc", days: [page("https://github.com/x/y")] }).success, true);
  assert.equal(parse({ device: "pc", days: [page("https://github.com/@user")] }).success, true, "an @ in the path is no credential");
  for (const url of ["https://user:pass@github.com/x", "https://user@github.com/x", "https://github.com@evil.com/x", "https://user:@github.com/x"]) {
    assert.equal(parse({ device: "pc", days: [page(url)] }).success, false, url);
  }
});

test("a browser's window title is dropped whatever its spelling and the day still lands; any other app's stays (RT-16)", () => {
  const kept = (app: string) => {
    const result = withDay({ windows: [{ app, title: "Bandeja de entrada", seconds: 5 }] });
    assert.ok(result.success, app);
    return result.data.days[0].windows?.length ?? 0;
  };
  for (const app of ["chrome.exe", "Chrome.EXE", "msedge.exe", "firefox", "brave.exe", "opera.exe", "vivaldi.exe", " chrome.exe "]) {
    assert.equal(kept(app), 0, app);
  }
  assert.equal(kept("Code.exe"), 1);
  assert.equal(kept("chromeless-notes.exe"), 1, "a name that only starts like a browser's");
});
