import { z } from "zod";

import { findSecret } from "@/lib/notes/privacy";
import { idSchema } from "@/lib/notes/schema";

export const VALUE_LIMIT = 2000;

// RC-40: a label names what the value opens. It lives in the clear, so RC-26 reads it like a note's title.
export const labelSchema = z
  .string()
  .transform((label) => label.normalize("NFC").trim())
  .pipe(
    z
      .string()
      .min(1, "labelEmpty")
      .max(80, "labelLong")
      .refine((label) => !/[\r\n]/.test(label), "labelLines")
      .refine((label) => findSecret(label) === null, "labelSecret"),
  );

export const valueSchema = z.string().min(1, "valueEmpty").max(VALUE_LIMIT, "valueLong");

// The one shape the form, the action and the MCP tool all run.
export const saveSecretSchema = z.object({ noteId: idSchema, label: labelSchema, value: valueSchema });
const base64 = (max: number) => z.string().min(1, "invalid").max(max, "valueLong").regex(/^[A-Za-z0-9+/]+={0,2}$/, "invalid");

// RC-45: a «solo yo» secret as the browser sealed it. The server checks its shape and stores it as it came; a value of
// 2000 characters is at most 8000 UTF-8 bytes, 10 668 in base64.
export const saveBrowserSecretSchema = z.object({
  noteId: idSchema,
  label: labelSchema,
  ciphertext: base64(10_668),
  iv: z.string().length(16, "invalid").regex(/^[A-Za-z0-9+/]+={0,2}$/, "invalid"),
  authTag: z.string().length(24, "invalid").regex(/^[A-Za-z0-9+/]+={0,2}$/, "invalid"),
});

export const secretRefSchema = z.object({ noteId: idSchema, label: labelSchema });

/** The key of the first thing wrong, a message of `secrets.problems`. */
export function secretProblem(error: z.ZodError): string {
  const message = error.issues[0]?.message ?? "invalid";
  return message.startsWith("Invalid") ? "invalid" : message;
}
