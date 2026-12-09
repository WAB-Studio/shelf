"use server";

import { revalidatePath } from "next/cache";

import { SecretsKeyError } from "@/lib/secrets/crypto";
import { deleteSecret, revealSecret, saveSecret } from "@/lib/secrets/queries";
import { saveSecretSchema, secretProblem, secretRefSchema } from "@/lib/secrets/schema";

// `problem` is a key of the `secrets.problems` messages; a value is never in one.
export type SecretOutcome<T = null> = { ok: true; value: T } | { ok: false; problem: string };

const failed = (error: unknown): SecretOutcome<never> => {
  if (error instanceof SecretsKeyError) return { ok: false, problem: "keyMissing" };
  // The name alone: the driver's message carries the query and its parameters.
  console.error("secret action failed:", error instanceof Error ? error.name : "unknown");
  return { ok: false, problem: "failed" };
};

// RC-40: saves a value under a label of the note, overwriting the same label.
export async function saveNoteSecret(input: unknown): Promise<SecretOutcome<"created" | "updated">> {
  const parsed = saveSecretSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problem: secretProblem(parsed.error) };
  try {
    const status = await saveSecret(parsed.data);
    if (status === "note_not_found") return { ok: false, problem: "noteMissing" };
    revalidatePath(`/notas/${parsed.data.noteId}`);
    return { ok: true, value: status };
  } catch (error) {
    return failed(error);
  }
}

// RC-40: the one place the web decrypts, on a press of «Mostrar» or «Copiar».
export async function revealNoteSecret(input: unknown): Promise<SecretOutcome<string>> {
  const parsed = secretRefSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problem: secretProblem(parsed.error) };
  try {
    const value = await revealSecret(parsed.data.noteId, parsed.data.label, { source: "web", via: null });
    return value === null ? { ok: false, problem: "secretMissing" } : { ok: true, value };
  } catch (error) {
    return failed(error);
  }
}

export async function deleteNoteSecret(input: unknown): Promise<SecretOutcome> {
  const parsed = secretRefSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problem: secretProblem(parsed.error) };
  try {
    if (!(await deleteSecret(parsed.data.noteId, parsed.data.label))) return { ok: false, problem: "secretMissing" };
    revalidatePath(`/notas/${parsed.data.noteId}`);
    return { ok: true, value: null };
  } catch (error) {
    return failed(error);
  }
}
