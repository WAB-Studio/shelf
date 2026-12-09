"use server";

import { revalidatePath } from "next/cache";

import { dismissHint, replaceByHint } from "@/lib/notes/write";
import { hintSchema } from "@/lib/notes/schema";

export type HintOutcome = { ok: true } | { ok: false; reason: string };

const stale = (reason: string): HintOutcome => ({ ok: false, reason });

// RC-56: «Esta la reemplaza» appends «Reemplaza a: [[Y]]» to the note through the normal save.
export async function replaceFromHint(input: unknown): Promise<HintOutcome> {
  const parsed = hintSchema.safeParse(input);
  if (!parsed.success) return stale("note_not_found");
  const result = await replaceByHint(parsed.data);
  if (!result.ok) return stale(result.reason);
  revalidatePath("/", "layout");
  return { ok: true };
}

// RC-56: «No tienen que ver».
export async function dismissFromHint(input: unknown): Promise<HintOutcome> {
  const parsed = hintSchema.safeParse(input);
  if (!parsed.success) return stale("note_not_found");
  const result = await dismissHint(parsed.data);
  if (!result.ok) return stale(result.reason);
  revalidatePath("/", "layout");
  return { ok: true };
}
