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
    words.push(
      line
        .replace(/^>\s*/, "")
        .replace(/^([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, "")
        .replace(/\[\[([^\]|]+)(\|([^\]]+))?\]\]/g, (_, target: string, _alias, alias?: string) => alias ?? target)
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/(\*\*|__|\*|_|`|~~)/g, ""),
    );
  }
  const text = words.join(" ").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max * 0.6)).trimEnd()}…`;
}
