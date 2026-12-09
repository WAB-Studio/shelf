// What the reading screens do to a body they show: hide its opening title, flip a task's box. No React, no session.

const OPENING_TITLE = /^(?:[ \t]*\r?\n)*[ \t]{0,3}#[ \t]+[^\n]*/;

/**
 * The body without its opening «# Title», which the page already shows. The line stays, empty, so the other lines keep
 * their numbers. Render only: the saved text is never changed.
 */
export function withoutTitle(body: string): string {
  const found = OPENING_TITLE.exec(body);
  return found ? `${found[0].replace(/[^\n]/g, "")}${body.slice(found[0].length)}` : body;
}

const TASK = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s)/;

/** The body with the task box on `line` (1-based) set to `done`; null when that line holds no task box. */
export function setTask(body: string, line: number, done: boolean): string | null {
  const lines = body.split("\n");
  const found = TASK.exec(lines[line - 1] ?? "");
  if (!found) return null;
  lines[line - 1] = `${found[1]}${done ? "x" : " "}${lines[line - 1].slice(found[0].length - found[3].length)}`;
  return lines.join("\n");
}
