"use client";

import { useEffect, useSyncExternalStore } from "react";

import type { Feathers } from "@/lib/review/feathers";
import { lastFeathers, readFeathers, REVIEW_DAY_EVENT, subscribeFeathers } from "@/lib/review/review-days";

// The feathers the review page last read in this tab. Null with no account, no connection, or before any read.
export function useFeathers(): Feathers | null {
  return useSyncExternalStore(subscribeFeathers, lastFeathers, () => null);
}

// The review page alone asks the server, again after each grade's day is stored: no other screen
// may reach the network to paint (RNL-08, RNL-12).
export function useReadFeathers(): void {
  useEffect(() => {
    const load = () => void readFeathers(Date.now());
    load();
    window.addEventListener(REVIEW_DAY_EVENT, load);
    return () => window.removeEventListener(REVIEW_DAY_EVENT, load);
  }, []);
}
