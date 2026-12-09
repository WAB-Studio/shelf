// One line of Markdown as the words a person reads. Emphasis and code come off only as a pair around words, so an
// identifier such as `STA12.PRECIO_U_L` keeps its underscores; a mark left alone stays as written.
export function plainLine(raw: string): string {
  return raw
    .trim()
    .replace(/^#{1,6}\s+/, "")
    .replace(/^>\s*/, "")
    .replace(/^([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, "")
    .replace(/\[\[([^\]|]+)(\|([^\]]+))?\]\]/g, (_, target: string, _alias, alias?: string) => alias ?? target)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, "$1")
    .replace(/(?<![\w*])\*(?=[^\s*])([^*]+?)(?<=[^\s*])\*(?![\w*])/g, "$1")
    .replace(/(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)/g, "$1")
    .replace(/(?<![\w_])_(?=[^\s_])([^_]+?)(?<=[^\s_])_(?![\w_])/g, "$1")
    .replace(/~~(?=\S)(.+?)(?<=\S)~~/g, "$1");
}

// A card's two lines from a note's opening: the words without their Markdown, headings and code left out.
export function excerpt(lead: string, max = 140): string {
  let fenced = false;
  const words: string[] = [];
  for (const raw of lead.split("\n")) {
    const line = raw.trim();
    if (/^(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced || line === "" || line.startsWith("#") || /^[-*_]{3,}$/.test(line) || line.startsWith("|")) continue;
    words.push(plainLine(line));
  }
  const text = words.join(" ").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).trimEnd()}…`;
}
