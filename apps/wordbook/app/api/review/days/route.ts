import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { json } from "@/lib/http/responses";
import { countFeathers, daySchema, isPlausibleToday, shiftDay } from "@/lib/review/feathers";
import { getReader, withReaderDb } from "@/lib/session";
import { refuseCrossSiteRequest } from "@/lib/word/same-origin";

const recordRequestSchema = z.object({ day: daySchema });

// A grade marks the reader's local day. Idempotent: the day's second grade finds its row and changes nothing.
export async function POST(request: Request): Promise<Response> {
  const reader = await getReader();
  if (!reader) return json({ error: "unauthorized" }, 401);

  const refused = refuseCrossSiteRequest(request);
  if (refused) return refused;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return json({ error: "invalid" }, 400);
  }
  const parsed = recordRequestSchema.safeParse(raw);
  if (!parsed.success || !isPlausibleToday(parsed.data.day, Date.now())) return json({ error: "invalid" }, 400);

  try {
    await withReaderDb((tx) =>
      tx.execute(sql`insert into reading.review_days (user_id, day) values (${reader.id}, ${parsed.data.day}) on conflict do nothing`),
    );
  } catch (error) {
    console.error("[api/review/days] record failed", error);
    return json({ error: "failed" }, 500);
  }
  return json({ ok: true }, 200);
}

// The feathers panel: the streak ending today or yesterday, and the last seven days.
export async function GET(request: Request): Promise<Response> {
  const reader = await getReader();
  if (!reader) return json({ error: "unauthorized" }, 401);

  const today = new URL(request.url).searchParams.get("today") ?? "";
  if (!daySchema.safeParse(today).success || !isPlausibleToday(today, Date.now())) return json({ error: "invalid" }, 400);

  // Newest first, capped at ten years: the streak only walks back from today.
  const rows = await withReaderDb((tx) =>
    tx.execute<{ day: string }>(
      sql`select day::text as day from reading.review_days where user_id = ${reader.id} and day <= ${shiftDay(today, 1)} order by day desc limit 3660`,
    ),
  );
  return json(countFeathers(rows.map((row) => row.day), today), 200);
}
