import type { Feathers } from "./feathers";
import { localDay } from "./schedule";

// Fired once a grade's day is stored, so the feathers panel redraws.
export const REVIEW_DAY_EVENT = "wordbook:review-day";

// Never throws: a grade is already saved on the device, and a lost feather must not undo it.
export async function recordReviewDay(now: number): Promise<void> {
  try {
    const response = await fetch("/api/review/days", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ day: localDay(now) }),
    });
    // A reader with no account has no feathers to keep.
    if (response.status === 401) return;
    if (!response.ok) throw new Error(`status ${response.status}`);
    window.dispatchEvent(new Event(REVIEW_DAY_EVENT));
  } catch (error) {
    console.error("[review] recording the review day failed", error);
  }
}

// Null with no account or no connection: the panel is then left out.
export async function readFeathers(now: number): Promise<Feathers | null> {
  try {
    const response = await fetch(`/api/review/days?today=${localDay(now)}`, { cache: "no-store" });
    return response.ok ? ((await response.json()) as Feathers) : null;
  } catch {
    return null;
  }
}
