import type { Link, Nodes, Parents, PhrasingContent, Root } from "mdast";

// RC-03: `[[Título]]`, `[[Título|texto]]` and `[[Título#Sección]]`; the target is what `nodex.link_targets_of` reads.
const WIKILINK = /\[\[([^\][|#\n\r]{1,120})(?:#([^\][|\n\r]*))?(?:\|([^\][\n\r]*))?\]\]/g;

/** What the page knows of each live note, keyed by its title in lower case. */
export type KnownNotes = Map<string, { id: string; folder: string }>;

export const pendingHref = (title: string) => `/notas/nueva?titulo=${encodeURIComponent(title)}`;

function linkFor(match: RegExpExecArray, known: KnownNotes): Link {
  const title = match[1].trim();
  const section = match[2]?.trim();
  const label = match[3]?.trim() || (section ? `${title} › ${section}` : title);
  const note = known.get(title.toLowerCase());
  return {
    type: "link",
    url: note ? `/notas/${note.id}` : pendingHref(title),
    children: [{ type: "text", value: label }],
    // react-markdown hands these to the `a` component as props: the folder draws the colour, the lack of one the amber.
    data: { hProperties: note ? { dataFolder: note.folder } : { dataPending: "true" } },
  };
}

function split(value: string, known: KnownNotes): PhrasingContent[] | null {
  const parts: PhrasingContent[] = [];
  let last = 0;
  for (const match of value.matchAll(WIKILINK)) {
    if (match.index > last) parts.push({ type: "text", value: value.slice(last, match.index) });
    parts.push(linkFor(match as RegExpExecArray, known));
    last = match.index + match[0].length;
  }
  if (parts.length === 0) return null;
  if (last < value.length) parts.push({ type: "text", value: value.slice(last) });
  return parts;
}

function walk(node: Nodes, known: KnownNotes) {
  // Code is never a link, and a link inside a link is no link.
  if (!("children" in node) || node.type === "link" || node.type === "linkReference") return;
  const parent = node as Parents;
  const next: Nodes[] = [];
  for (const child of parent.children as Nodes[]) {
    if (child.type === "text") next.push(...(split(child.value, known) ?? [child]));
    else {
      walk(child, known);
      next.push(child);
    }
  }
  (parent as { children: Nodes[] }).children = next;
}

/** A remark plugin that turns each `[[…]]` in running text into a link to its note, or to creating it. */
export function remarkWikiLinks({ known }: { known: KnownNotes }) {
  return (tree: Root) => walk(tree, known);
}

// RC-52: the tags a note carries, as `nodex.tags_of` reads them: a `#` after a space or the line's start, then a letter.
const TAG = /(^|\s)#([A-Za-zÀ-ÖØ-öø-ɏ][0-9A-Za-zÀ-ÖØ-öø-ɏ_/-]*)/g;

function splitTags(value: string): PhrasingContent[] | null {
  const parts: PhrasingContent[] = [];
  let last = 0;
  for (const match of value.matchAll(TAG)) {
    const start = match.index + match[1].length;
    if (start > last) parts.push({ type: "text", value: value.slice(last, start) });
    parts.push({
      type: "link",
      url: `/notas?tag=${encodeURIComponent(match[2].toLowerCase())}`,
      children: [{ type: "text", value: `#${match[2]}` }],
      data: { hProperties: { dataTag: "true" } },
    });
    last = start + match[2].length + 1;
  }
  if (parts.length === 0) return null;
  if (last < value.length) parts.push({ type: "text", value: value.slice(last) });
  return parts;
}

function walkTags(node: Nodes) {
  if (!("children" in node) || node.type === "link" || node.type === "linkReference") return;
  const parent = node as Parents;
  const next: Nodes[] = [];
  for (const child of parent.children as Nodes[]) {
    if (child.type === "text") next.push(...(splitTags(child.value) ?? [child]));
    else {
      walkTags(child);
      next.push(child);
    }
  }
  (parent as { children: Nodes[] }).children = next;
}

/** A remark plugin that turns each `#tag` in running text into a link to the notes that carry it. Runs after the wiki links. */
export function remarkTags() {
  return (tree: Root) => walkTags(tree);
}
