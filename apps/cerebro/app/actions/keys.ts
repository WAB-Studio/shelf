"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { keyNameSchema } from "@/lib/key-format";
import { mintKey, revokeKey } from "@/lib/keys";
import { getPerson } from "@/lib/session";

export type MintResult = { ok: true; key: string } | { ok: false; error: "nameInvalid" | "mintFailed" };

// RC-17: the key leaves here once and is never read back.
export async function mintClaudeCodeKey(name: string): Promise<MintResult> {
  const parsed = keyNameSchema.safeParse(name);
  if (!parsed.success) return { ok: false, error: "nameInvalid" };
  if ((await getPerson()) === null) return { ok: false, error: "mintFailed" };

  try {
    const { key } = await mintKey(parsed.data);
    revalidatePath("/claude");
    return { ok: true, key };
  } catch (error) {
    console.error("key mint refused", error);
    return { ok: false, error: "mintFailed" };
  }
}

// A revoked key reaches nothing from the next request on (RC-17).
export async function revokeClaudeKey(id: string): Promise<{ ok: boolean }> {
  if (!z.uuid().safeParse(id).success || (await getPerson()) === null) return { ok: false };
  try {
    const revoked = await revokeKey(id);
    revalidatePath("/claude");
    return { ok: revoked };
  } catch (error) {
    console.error("key revoke refused", error);
    return { ok: false };
  }
}
