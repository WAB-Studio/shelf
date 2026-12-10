import { z } from "zod";

import { blockInput, newBlock, untracked, type NewBlock } from "@/lib/blocks";
import { dailyRows, MAX_EXPORT_DAYS } from "@/lib/daily";
import { formatDuration } from "@/lib/duration";
import { fill, sum } from "@/lib/totals";
import { daysOfWeek, mondayOf } from "@/lib/week";
import type { AppTime, ClaudeDay, DayApp, DayTotal, WindowTime } from "@/lib/queries";
import { projectsOf } from "@/lib/vscode-project";
import { addDays, isCivilDay } from "@/lib/zone";

import mcp from "../../messages/es/mcp.json";
import time from "../../messages/es/time.json";

// What a tool reads and writes, handed in so the shapes stay pure and testable without a database.
export type Reads = {
  appsBetween(from: string, to: string): Promise<AppTime[]>;
  dayTotals(from: string, to: string): Promise<DayTotal[]>;
  claudeBetween(from: string, to: string): Promise<ClaudeDay[]>;
  appsByDay(from: string, to: string): Promise<DayApp[]>;
  uploadedDays(from: string, to: string): Promise<string[]>;
  editorWindowsBetween(from: string, to: string): Promise<WindowTime[]>;
  insertBlock(block: NewBlock): Promise<string>;
};

export type ToolOutcome = { ok: true; value: Record<string, unknown> } | { ok: false; error: keyof typeof mcp.errors };

export type ToolSpec = {
  name: keyof typeof mcp.tools;
  description: string;
  input: z.ZodObject;
  /** A tool that writes answers its `nexus/commandId` once (`answerCommandsOnce`); every other one only reads. */
  writes?: true;
  run(reads: Reads, input: Record<string, unknown>, today: string): Promise<ToolOutcome>;
};

const MAX_RANGE_DAYS = MAX_EXPORT_DAYS;

// The projects are the workspace folders of RT-23 seen in this many days; one not seen in the last ARCHIVED_AFTER is archived.
const PROJECT_DAYS = 90;
const ARCHIVED_AFTER = 30;

const day = z.string().optional();

const timed = <T extends { seconds: number }>(row: T) => ({ ...row, text: formatDuration(row.seconds, time.duration) });

function dayOf(value: unknown, today: string): string | null {
  if (value === undefined) return today;
  return typeof value === "string" && isCivilDay(value) ? value : null;
}

async function span(reads: Reads, from: string, to: string) {
  const [totals, apps] = await Promise.all([reads.dayTotals(from, to), reads.appsBetween(from, to)]);
  return {
    days: fill(from, to, totals).map(timed),
    apps: apps.map(timed),
    total: timed({ seconds: sum(apps) }),
  };
}

export const tools: ToolSpec[] = [
  {
    name: "get_day",
    description: mcp.tools.get_day,
    input: z.object({ day }),
    async run(reads, input, today) {
      const one = dayOf(input.day, today);
      if (one === null) return { ok: false, error: "day" };
      const apps = await reads.appsBetween(one, one);
      return { ok: true, value: { day: one, apps: apps.map(timed), total: timed({ seconds: sum(apps) }) } };
    },
  },
  {
    name: "get_week",
    description: mcp.tools.get_week,
    input: z.object({ day }),
    async run(reads, input, today) {
      const one = dayOf(input.day, today);
      if (one === null) return { ok: false, error: "day" };
      const days = daysOfWeek(mondayOf(one));
      return { ok: true, value: { from: days[0], to: days[6], ...(await span(reads, days[0], days[6])) } };
    },
  },
  {
    name: "get_range",
    description: mcp.tools.get_range,
    input: z.object({ from: z.string(), to: z.string() }),
    async run(reads, input) {
      const { from, to } = input as { from: string; to: string };
      if (!isCivilDay(from) || !isCivilDay(to)) return { ok: false, error: "day" };
      if (from > to || addDays(from, MAX_RANGE_DAYS - 1) < to) return { ok: false, error: "range" };
      return { ok: true, value: { from, to, ...(await span(reads, from, to)) } };
    },
  },
  {
    name: "get_daily",
    description: mcp.tools.get_daily,
    input: z.object({ from: z.string(), to: z.string() }),
    async run(reads, input, today) {
      const { from, to } = input as { from: string; to: string };
      if (!isCivilDay(from) || !isCivilDay(to)) return { ok: false, error: "day" };
      if (from > to || addDays(from, MAX_RANGE_DAYS - 1) < to) return { ok: false, error: "range" };
      const [totals, claude, apps, uploaded] = await Promise.all([reads.dayTotals(from, to), reads.claudeBetween(from, to), reads.appsByDay(from, to), reads.uploadedDays(from, to)]);
      return { ok: true, value: { from, to, days: dailyRows(from, to, totals, claude, apps, time.system, today, new Set(uploaded)) } };
    },
  },
  {
    name: "list_projects",
    description: mcp.tools.list_projects,
    input: z.object({}),
    async run(reads, _input, today) {
      const [all, recent] = await Promise.all([
        reads.editorWindowsBetween(addDays(today, 1 - PROJECT_DAYS), today),
        reads.editorWindowsBetween(addDays(today, 1 - ARCHIVED_AFTER), today),
      ]);
      const active = new Set(projectsOf(recent).map((one) => one.project));
      const projects = projectsOf(all).map((one) => ({ id: one.project, name: one.project, archived: !active.has(one.project) }));
      return { ok: true, value: { projects: projects.sort((a, b) => Number(a.archived) - Number(b.archived)) } };
    },
  },
  {
    name: "log_block",
    description: mcp.tools.log_block,
    input: blockInput,
    writes: true,
    async run(reads, input) {
      const parsed = blockInput.safeParse(input);
      if (!parsed.success) return { ok: false, error: "block" };
      const block = newBlock(parsed.data);
      const id = await reads.insertBlock(block);
      return { ok: true, value: { id, day: block.day, kind: block.kind, title: block.title, seconds: block.seconds, trackedSeconds: block.tracked, addedSeconds: untracked(block) } };
    },
  },
];
