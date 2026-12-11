import { z } from "zod";

// RC-103: the places a person dragged notes to, kept per person.
export type Point = { x: number; y: number };
export type Positions = Record<string, Point>;

const pointSchema = z.object({ x: z.number(), y: z.number() });
// A place saved by the current layout carries its version; one saved before has none, or an older one, and is dropped.
const LAYOUT_VERSION = 7;
// The server stamps each saved place with the note's folder (`f`, app/actions/save-layout.ts).
const savedPointSchema = pointSchema.extend({ v: z.literal(LAYOUT_VERSION), f: z.string() });
/**
 * A saved place, when the current layout wrote it while the note was in `folder`; null otherwise. A note moved to
 * another folder is placed again inside its new folder, so its old place does not stretch the new outline across the map.
 */
export function savedPlace(raw: unknown, folder: string): Point | null {
  const parsed = savedPointSchema.safeParse(raw);
  return parsed.success && parsed.data.f === folder ? { x: parsed.data.x, y: parsed.data.y } : null;
}
/** The places as they are written down, each with the layout version. */
export const stampPositions = (positions: Positions) => Object.fromEntries(Object.entries(positions).map(([id, at]) => [id, { ...at, v: LAYOUT_VERSION }]));
// The saved layout: note id to its place. One schema for the browser and the server action.
export const positionsSchema = z.record(z.uuid(), pointSchema).refine((positions) => Object.keys(positions).length <= 2500);
