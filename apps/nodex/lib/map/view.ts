// The map's last zoom and pan, kept in this tab's sessionStorage so a reload (the desktop app reloads its views)
// opens where the person left it rather than fitting the whole map again.

import { z } from "zod";

export type MapView = { zoom: number; pan: { x: number; y: number } };

const KEY = "nodex.map.view";
const viewSchema = z.object({ zoom: z.number().positive(), pan: z.object({ x: z.number(), y: z.number() }) });

export function readMapView(): MapView | null {
  try {
    const parsed = viewSchema.safeParse(JSON.parse(sessionStorage.getItem(KEY) ?? "null"));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeMapView(view: MapView): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(view));
  } catch {
    // Storage refused: the next load fits the map, as before.
  }
}
