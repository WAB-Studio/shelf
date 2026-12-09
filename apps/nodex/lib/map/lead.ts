// A card's lead from a note's opening: plain words, no headings (the title already says it), cut at a word with «…».
const LEAD_LENGTH = 200;

// An emphasis mark closes only at a word's edge, so `_CLAUDE` and `snake_case` keep their underscores.
const EMPHASIS = /(^|[\s(])(\*\*|__|\*|_)(?=\S)((?:(?!\2)[^\n])*?\S)\2(?=$|[\s).,;:!?])/g;

export function leadOf(body: string, max = LEAD_LENGTH): string {
  let fenced = false;
  const lines: string[] = [];
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (/^(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced || line === "" || line.startsWith("#") || /^[-*_]{3,}$/.test(line) || line.startsWith("|")) continue;
    lines.push(
      line
        .replace(/^>\s*/, "")
        .replace(/^([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, "")
        .replace(/\[\[([^\]|]+)(\|([^\]]+))?\]\]/g, (_, target: string, _alias, alias?: string) => alias ?? target)
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/`|~~/g, "")
        .replace(EMPHASIS, "$1$3")
        .replace(/\*\*/g, ""),
    );
  }
  const text = lines.join(" ").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > max * 0.5 ? space : max).trimEnd().replace(/[,;:.\-–—]+$/, "")}…`;
}
