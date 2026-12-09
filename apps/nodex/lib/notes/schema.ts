import { z } from "zod";

import { findSecret, type SecretKind } from "./privacy";

export const BODY_LIMIT = 100_000;

// RC-01: the shape `notes_title_shape`, `notes_title_windows` and the folder checks hold in the database. Each message is a key.
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])([.]|$)/i;
const RESERVED_FOLDER = /(^|\/)(con|prn|aux|nul|com[1-9]|lpt[1-9])([.][^/]*)?(\/|$)/i;

export const titleSchema = z
  .string()
  .transform((title) => title.normalize("NFC").trim())
  .pipe(
    z
      .string()
      .min(1, "titleEmpty")
      .max(120, "titleLong")
      .refine((title) => !/[\\/:*?"<>|#^[\]]/.test(title), "titleChars")
      .refine((title) => !title.startsWith("."), "titleDot")
      .refine((title) => !RESERVED.test(title), "titleReserved"),
  );

export const folderSchema = z
  .string()
  .transform((folder) => folder.normalize("NFC").trim().replace(/\s*\/\s*/g, "/"))
  .pipe(
    z.union([
      z.literal(""),
      z
        .string()
        .regex(/^[^/.][^/]{0,119}(\/[^/.][^/]{0,119}){0,2}$/, "folderShape")
        .refine((folder) => !/[\\:*?"<>|#^[\]]/.test(folder), "folderShape")
        .refine((folder) => !RESERVED_FOLDER.test(folder) && !/[. ](\/|$)/.test(folder), "folderReserved"),
    ], "folderShape"),
  );

export const bodySchema = z.string().max(BODY_LIMIT, "bodyLong");

// RC-26: the one check the form and the action both run.
function refuseSecrets(value: { title: string; folder?: string; body?: string }, ctx: z.RefinementCtx) {
  const found = [
    { field: "title", hit: findSecret(value.title) },
    { field: "folder", hit: findSecret(value.folder ?? "") },
    { field: "body", hit: findSecret(value.body ?? "") },
  ].find((candidate) => candidate.hit);
  if (found?.hit) ctx.addIssue({ code: "custom", message: "secret", path: [found.field], params: found.hit });
}

const id = z.string().uuid();
const baseVersion = z.number().int().min(1);

const fields = { title: titleSchema, folder: folderSchema, body: bodySchema };

/** A new note's fields (RC-31); the body may be empty. */
export const newNoteSchema = z.object(fields).superRefine(refuseSecrets);
/** A save names the version it was edited from (RC-09). */
export const saveSchema = z.object({ id, baseVersion, ...fields }).superRefine(refuseSecrets);
/** RC-83: one task box ticked or unticked, by its line in the text the person is reading. */
export const tickSchema = z.object({ id, baseVersion, line: z.number().int().min(1).max(100_000), done: z.boolean() });
export const renameSchema = z.object({ id, baseVersion, title: titleSchema }).superRefine(refuseSecrets);
export const idSchema = id;
/** RC-56: the note and the one its hint names. */
export const hintSchema = z.object({ id, otherId: id });
export const versionSchema = z.object({ id, version: z.number().int().min(1) });

export type NoteFailure =
  | { field: "title" | "folder" | "body"; code: string; line?: undefined; kind?: undefined }
  | { field: "title" | "folder" | "body"; code: "secret"; line: number; kind: SecretKind };

/** The first thing wrong with the input, as the field and the key the form shows. */
export function failureOf(error: z.ZodError): NoteFailure {
  const issue = error.issues[0];
  const field = (issue.path.find((part) => part === "title" || part === "folder" || part === "body") ?? "body") as "title" | "folder" | "body";
  if (issue.code === "custom" && issue.message === "secret") {
    const { line, kind } = (issue as { params?: { line: number; kind: SecretKind } }).params!;
    return { field, code: "secret", line, kind };
  }
  return { field, code: issue.message.startsWith("Invalid") ? "invalid" : issue.message };
}
