import type { NoteFailure } from "./schema";

/** Looks a key of the `problems` messages up, with its values. */
export type Say = (key: string, values?: Record<string, string | number>) => string;

/** Says in Spanish why a form or a write did not pass; the line and the kind of a secret, never its value (RC-26). */
export function failureMessage(say: Say, found: NoteFailure): string {
  return found.kind ? say("secret", { line: found.line, kind: say(`kinds.${found.kind}`) }) : say(found.code);
}
