import { z } from "zod";

import { ITERATIONS, KDF } from "./crypto";

export const PASSPHRASE_MIN = 12;

// Run by the form alone: the passphrase never reaches the server, so no server schema sees it.
export const newPassphraseSchema = z
  .object({ passphrase: z.string().min(PASSPHRASE_MIN, "passphraseShort"), again: z.string() })
  .refine((value) => value.passphrase === value.again, { path: ["again"], message: "passphraseMismatch" });

const base64 = (bytes: number) => z.string().length(Math.ceil(bytes / 3) * 4).regex(/^[A-Za-z0-9+/]+={0,2}$/, "invalid");

// What the browser sends to create the vault, and what the server validates before it stores it.
export const vaultRecordSchema = z.object({
  kdf: z.literal(KDF),
  iterations: z.literal(ITERATIONS),
  salt: base64(16),
  // base64 of the ciphertext of the fixed string, a dot, base64 of its 16-byte tag.
  verifier: z.string().regex(/^[A-Za-z0-9+/]+={0,2}\.[A-Za-z0-9+/]{22}==$/, "invalid").max(200),
  verifierIv: base64(12),
});

/** The key of the first thing wrong, a message of `vault.problems`. */
export function vaultProblem(error: z.ZodError): string {
  const message = error.issues[0]?.message ?? "invalid";
  return message.startsWith("Invalid") ? "invalid" : message;
}
