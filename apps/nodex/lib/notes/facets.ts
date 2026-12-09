// RC-66: which tags the filter row offers and which wait behind «Más…». Free of the session so a test reads it.

export type TagCount = { tag: string; count: number };

// A tag one note carries filters to that note alone; it is reached from the note instead.
export const TAG_MIN_NOTES = 2;
export const TAG_SHOWN = 10;

/**
 * The tags used by two notes or more, the most used first: ten shown, the rest behind «Más…». The tag the person is
 * filtering by always shows, so it can be taken off.
 */
export function splitTags(tags: TagCount[], selected: string): { shown: TagCount[]; more: TagCount[] } {
  const offered = tags.filter((entry) => entry.count >= TAG_MIN_NOTES).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  const shown = offered.slice(0, TAG_SHOWN);
  const more = offered.slice(TAG_SHOWN);
  if (selected && ![...shown, ...more].some((entry) => entry.tag === selected)) shown.push({ tag: selected, count: tags.find((entry) => entry.tag === selected)?.count ?? 0 });
  return { shown, more };
}

/** Whether `folder`, as typed, names no folder the notes use yet (an empty one is the root). */
export function isNewFolder(folder: string, folders: string[]): boolean {
  const typed = folder.normalize("NFC").trim();
  return typed !== "" && !folders.includes(typed);
}
