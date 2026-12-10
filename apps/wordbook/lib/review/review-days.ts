import type { Feathers } from "./feathers";
import { localDay } from "./schedule";

// Fired once a grade's day is stored, so the review page reads the feathers again.
export const REVIEW_DAY_EVENT = "wordbook:review-day";
// Fired when the feathers last read change, so the panel and the header's link redraw.
const FEATHERS_EVENT = "wordbook:feathers";

// The last feathers the review page read, kept for this tab: every other screen paints without a request.
let lastRead: Feathers | null = null;

function keep(next: Feathers | null): void {
  lastRead = next;
  window.dispatchEvent(new Event(FEATHERS_EVENT));
}

export function lastFeathers(): Feathers | null {
  return lastRead;
}

export function subscribeFeathers(onChange: () => void): () => void {
  window.addEventListener(FEATHERS_EVENT, onChange);
  return () => window.removeEventListener(FEATHERS_EVENT, onChange);
}

// The account's review days are gone: nothing may keep naming their streak.
export function forgetFeathers(): void {
  keep(null);
}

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

// The review page's read. Null with no account or no connection: the panel and the link are then left out.
export async function readFeathers(now: number): Promise<void> {
  try {
    const response = await fetch(`/api/review/days?today=${localDay(now)}`, { cache: "no-store" });
    keep(response.ok ? ((await response.json()) as Feathers) : null);
  } catch {
    keep(null);
  }
}
