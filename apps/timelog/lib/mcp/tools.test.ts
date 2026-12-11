import assert from "node:assert/strict";
import { test } from "node:test";

import type { NewBlock } from "@/lib/blocks";

import { tools, type Reads } from "./tools";

const TODAY = "2026-10-28";

function tool(name: string) {
  const spec = tools.find((one) => one.name === name);
  assert.ok(spec);
  return spec;
}

// A fake store: the asked ranges are recorded, the rows are fixed.
function fakeReads() {
  const asked: string[] = [];
  const written: NewBlock[] = [];
  const reads: Reads = {
    async appsBetween(from, to) {
      asked.push(`apps ${from}..${to}`);
      return [
        { app: "Code.exe", seconds: 11520 },
        { app: "chrome.exe", seconds: 40 },
      ];
    },
    async dayTotals(from, to) {
      asked.push(`days ${from}..${to}`);
      return [{ day: "2026-10-27", seconds: 11560 }];
    },
    async claudeBetween(from, to) {
      asked.push(`claude ${from}..${to}`);
      return [{ day: "2026-10-27", code: 3600, web: 600, desktop: 0 }];
    },
    async appsByDay(from, to) {
      asked.push(`byday ${from}..${to}`);
      return [{ day: "2026-10-27", app: "Code.exe", seconds: 11520 }];
    },
    async uploadedDays(from, to) {
      asked.push(`uploaded ${from}..${to}`);
      return ["2026-10-27", "2026-10-28"];
    },
    async editorWindowsBetween(from, to) {
      asked.push(`editors ${from}..${to}`);
      const recent = from > "2026-09-01";
      return [
        { app: "Code.exe", title: "page.tsx — shelf — Visual Studio Code", seconds: 7200 },
        ...(recent ? [] : [{ app: "Code.exe", title: "main.rs — old-game — Visual Studio Code", seconds: 600 }]),
      ];
    },
    async insertBlock(block) {
      written.push(block);
      return "block-1";
    },
  };
  return { reads, asked, written };
}

test("get_day reads today when no day is given, with each time in text beside its seconds", async () => {
  const { reads, asked } = fakeReads();
  const outcome = await tool("get_day").run(reads, {}, TODAY);
  assert.deepEqual(asked, ["apps 2026-10-28..2026-10-28"]);
  assert.deepEqual(outcome, {
    ok: true,
    value: {
      day: TODAY,
      apps: [
        { app: "Code.exe", seconds: 11520, text: "3 h 12 min" },
        { app: "chrome.exe", seconds: 40, text: "< 1 min" },
      ],
      total: { seconds: 11560, text: "3 h 12 min" },
    },
  });
});

test("get_week reads Monday to Sunday and fills a day with nothing at zero", async () => {
  const { reads, asked } = fakeReads();
  const outcome = await tool("get_week").run(reads, { day: "2026-11-01" }, TODAY);
  assert.deepEqual(asked.sort(), ["apps 2026-10-26..2026-11-01", "days 2026-10-26..2026-11-01"]);
  assert.ok(outcome.ok);
  const days = outcome.value.days as { day: string; seconds: number }[];
  assert.equal(days.length, 7);
  assert.deepEqual(days.slice(0, 2).map((one) => one.seconds), [0, 11560]);
  assert.equal(outcome.value.from, "2026-10-26");
});

test("a day that is not a real date is refused before anything is read", async () => {
  const { reads, asked } = fakeReads();
  assert.deepEqual(await tool("get_day").run(reads, { day: "2026-02-30" }, TODAY), { ok: false, error: "day" });
  assert.deepEqual(await tool("get_week").run(reads, { day: 5 }, TODAY), { ok: false, error: "day" });
  assert.deepEqual(asked, []);
});

test("get_range takes up to 366 days, from on or before to", async () => {
  const { reads } = fakeReads();
  const range = tool("get_range");
  assert.ok((await range.run(reads, { from: "2026-01-01", to: "2027-01-01" }, TODAY)).ok);
  assert.deepEqual(await range.run(reads, { from: "2026-01-01", to: "2027-01-02" }, TODAY), { ok: false, error: "range" });
  assert.deepEqual(await range.run(reads, { from: "2026-10-28", to: "2026-10-27" }, TODAY), { ok: false, error: "range" });
  assert.ok((await range.run(reads, { from: TODAY, to: TODAY }, TODAY)).ok);
});

test("get_daily answers one row per day with Claude's time and the top app, from the same reads as the export (RT-15)", async () => {
  const { reads, asked } = fakeReads();
  const outcome = await tool("get_daily").run(reads, { from: "2026-10-26", to: "2026-10-28" }, TODAY);
  assert.deepEqual(asked.sort(), ["byday 2026-10-26..2026-10-28", "claude 2026-10-26..2026-10-28", "days 2026-10-26..2026-10-28", "uploaded 2026-10-26..2026-10-28"]);
  assert.ok(outcome.ok);
  const days = outcome.value.days as Record<string, unknown>[];
  assert.deepEqual(days.map((one) => one.day), ["2026-10-26", "2026-10-27", "2026-10-28"]);
  assert.deepEqual(days[1], {
    day: "2026-10-27",
    total_seconds: 11560,
    claude_code_seconds: 3600,
    claude_ai_seconds: 600,
    claude_desktop_seconds: 0,
    claude_seconds: 4200,
    claude_screen_seconds: 600,
    top_app: "VS Code",
    top_app_seconds: 11520,
    uploaded: 1,
  });
  assert.equal(days[0].claude_screen_seconds, 0);
  assert.deepEqual(days.map((one) => one.uploaded), [0, 1, 1]);
});

test("get_daily refuses a bad day or a range past 366 days before reading", async () => {
  const { reads, asked } = fakeReads();
  const daily = tool("get_daily");
  assert.deepEqual(await daily.run(reads, { from: "2026-02-30", to: "2026-03-01" }, TODAY), { ok: false, error: "day" });
  assert.deepEqual(await daily.run(reads, { from: "2026-01-01", to: "2027-01-02" }, TODAY), { ok: false, error: "range" });
  assert.deepEqual(asked, []);
});

test("list_projects names the VS Code folders of the last 90 days, the ones unseen in 30 days archived (RT-37)", async () => {
  const { reads, asked } = fakeReads();
  const outcome = await tool("list_projects").run(reads, {}, TODAY);
  assert.deepEqual(asked.sort(), ["editors 2026-07-31..2026-10-28", "editors 2026-09-29..2026-10-28"]);
  assert.deepEqual(outcome, {
    ok: true,
    value: {
      projects: [
        { id: "shelf", name: "shelf", archived: false },
        { id: "old-game", name: "old-game", archived: true },
      ],
    },
  });
});

test("log_block writes the block on its Bogotá day and adds only the time the tracker never counted (RT-37)", async () => {
  const { reads, written } = fakeReads();
  const outcome = await tool("log_block").run(reads, { kind: "meeting", title: "Weekly sync", start: "2026-10-28T02:30:00Z", durationSeconds: 3600, trackedSeconds: 2400, projectId: "shelf" }, TODAY);
  assert.deepEqual(outcome, { ok: true, value: { id: "block-1", day: "2026-10-27", kind: "meeting", title: "Weekly sync", seconds: 3600, trackedSeconds: 2400, addedSeconds: 1200 } });
  assert.deepEqual(written, [{ day: "2026-10-27", kind: "meeting", title: "Weekly sync", startedAt: new Date("2026-10-28T02:30:00Z"), seconds: 3600, tracked: 2400, project: "shelf" }]);
});

test("log_block refuses content beside the title, a multi-line title and more tracked than the block lasted (RT-37)", async () => {
  const { reads, written } = fakeReads();
  const block = { kind: "study", title: "Cell biology", start: "2026-10-28T14:00:00-05:00", durationSeconds: 1800 };
  const refused = [
    { ...block, transcript: "the whole lecture" },
    { ...block, notes: "what I studied" },
    { ...block, title: "Cell biology\nmitosis has four phases" },
    { ...block, trackedSeconds: 1801 },
    { ...block, kind: "call" },
    { ...block, start: "yesterday" },
  ];
  for (const input of refused) assert.deepEqual(await tool("log_block").run(reads, input, TODAY), { ok: false, error: "block" }, JSON.stringify(input));
  assert.deepEqual(written, []);
  assert.ok((await tool("log_block").run(reads, block, TODAY)).ok);
});
