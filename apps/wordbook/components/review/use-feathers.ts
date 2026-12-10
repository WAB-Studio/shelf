"use client";

import { useEffect, useState } from "react";

import type { Feathers } from "@/lib/review/feathers";
import { readFeathers, REVIEW_DAY_EVENT } from "@/lib/review/review-days";

// The reader's feathers, redrawn after each grade's day is stored. Null with no account, no connection or
// while loading.
export function useFeathers(): Feathers | null {
  const [feathers, setFeathers] = useState<Feathers | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => void readFeathers(Date.now()).then((next) => live && next && setFeathers(next));
    load();
    window.addEventListener(REVIEW_DAY_EVENT, load);
    return () => {
      live = false;
      window.removeEventListener(REVIEW_DAY_EVENT, load);
    };
  }, []);
  return feathers;
}
