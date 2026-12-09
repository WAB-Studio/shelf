"use server";

import { revalidatePath } from "next/cache";

import { SecretsKeyError } from "@/lib/secrets/crypto";
import { deleteSecret, readBrowserSecret, revealSecret, saveBrowserSecret, saveSecret, type BrowserSealed } from "@/lib/secrets/queries";
import { saveBrowserSecretSchema, saveSecretSchema, secretProblem, secretRefSchema } from "@/lib/secrets/schema";
import { createVaultRecord } from "@/lib/vault/queries";
import { vaultProblem, vaultRecordSchema } from "@/lib/vault/schema";

// `problem` is a key of the `secrets.problems` messages; a value is never in one.
export type SecretOutcome<T = null> = { ok: true; value: T } | { ok: false; problem: string };

const failed = (error: unknown): SecretOutcome<never> => {
  if (error instanceof SecretsKeyError) return { ok: false, problem: "keyMissing" };
  // The name alone: the driver's message carries the query and its parameters.
  console.error("secret action failed:", error instanceof Error ? error.name : "unknown");
  return { ok: false, problem: "failed" };
};

// RC-40: saves a value under a label of the note, overwriting the same label. The person who asked to overwrite a
// «solo yo» secret with a server-sealed one has confirmed it in the panel.
export async function saveNoteSecret(input: unknown): Promise<SecretOutcome<"created" | "updated">> {
  const parsed = saveSecretSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problem: secretProblem(parsed.error) };
  try {
    const status = await saveSecret({ ...parsed.data, replaceOnlyMe: true });
    if (status === "note_not_found" || status === "only_me") return { ok: false, problem: "noteMissing" };
    revalidatePath(`/notas/${parsed.data.noteId}`);
    return { ok: true, value: status };
  } catch (error) {
    return failed(error);
  }
}

// RC-45: stores a secret the browser sealed itself; the server checks its shape and keeps it as it came.
export async function saveNoteBrowserSecret(input: unknown): Promise<SecretOutcome<"created" | "updated">> {
  const parsed = saveBrowserSecretSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problem: secretProblem(parsed.error) };
  try {
    const status = await saveBrowserSecret(parsed.data);
    if (status === "note_not_found") return { ok: false, problem: "noteMissing" };
    revalidatePath(`/notas/${parsed.data.noteId}`);
    return { ok: true, value: status };
  } catch (error) {
    return failed(error);
  }
}

// RC-45: the ciphertext of a «solo yo» secret, which only the browser can open.
export async function readNoteBrowserSecret(input: unknown): Promise<SecretOutcome<BrowserSealed>> {
  const parsed = secretRefSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problem: secretProblem(parsed.error) };
  try {
    const sealed = await readBrowserSecret(parsed.data.noteId, parsed.data.label);
    return sealed === null ? { ok: false, problem: "secretMissing" } : { ok: true, value: sealed };
  } catch (error) {
    return failed(error);
  }
}

// RC-45: the vault's record, made once. The passphrase never comes here.
export async function createNoteVault(input: unknown): Promise<SecretOutcome> {
  const parsed = vaultRecordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problem: vaultProblem(parsed.error) };
  try {
    if (!(await createVaultRecord(parsed.data))) return { ok: false, problem: "vaultExists" };
    return { ok: true, value: null };
  } catch (error) {
    return failed(error);
  }
}

// RC-40, RC-43: the one place the web decrypts, on a press of «Mostrar» or «Copiar», and where «Pasar a solo yo» reads.
export async function revealNoteSecret(input: unknown): Promise<SecretOutcome<string>> {
  const parsed = secretRefSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problem: secretProblem(parsed.error) };
  try {
    const revealed = await revealSecret(parsed.data.noteId, parsed.data.label, { source: "web", via: null });
    if (revealed.status === "missing") return { ok: false, problem: "secretMissing" };
    if (revealed.status !== "ok") return { ok: false, problem: revealed.status === "only_me" ? "onlyMe" : "failed" };
    return { ok: true, value: revealed.value };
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
