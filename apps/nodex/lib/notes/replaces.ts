// RC-54: the line «Reemplaza a: [[Título]]» that declares what a note replaces. `nodex.replaces_of` reads the same.

// Code is no link (RC-03): the pattern of `nodex.link_targets_of`.
const CODE = /```[^`]*(?:`{1,2}[^`]+)*```|~~~[^~]*(?:~{1,2}[^~]+)*~~~|``(?:[^`\n]|`(?!`))+``|`[^`\n]+`/g;
const LABEL = /^\s*(?:[-*>]\s+)?(?:\*\*|__)?reemplaza\s+a\s*:/;
const LINK = /\[\[([^\][|#\n\r]{1,120})(?:[|#][^\][\n\r]*)?\]\]/g;

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Whether a line is the «Reemplaza a:» declaration itself. */
export const isReplacesLine = (line: string) => LABEL.test(fold(line));

/** The titles the body declares it replaces: the links on a line that starts «Reemplaza a:», once each, in order. */
export function replacesOf(body: string): string[] {
  const seen = new Set<string>();
  const titles: string[] = [];
  for (const line of body.replace(CODE, " ").split("\n")) {
    if (!LABEL.test(fold(line))) continue;
    for (const match of line.matchAll(LINK)) {
      const title = match[1].trim();
      if (title !== "" && !seen.has(title.toLowerCase())) {
        seen.add(title.toLowerCase());
        titles.push(title);
      }
    }
  }
  return titles;
}

/** The line a person's «Esta la reemplaza» appends. */
export const replacesLine = (title: string) => `Reemplaza a: [[${title}]]`;
