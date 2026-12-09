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
export const secretRefSchema = z.object({ noteId: idSchema, label: labelSchema });

/** The key of the first thing wrong, a message of `secrets.problems`. */
export function secretProblem(error: z.ZodError): string {
  const message = error.issues[0]?.message ?? "invalid";
  return message.startsWith("Invalid") ? "invalid" : message;
}
