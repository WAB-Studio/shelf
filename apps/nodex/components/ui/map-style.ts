import type { Css, NodeSingular, StylesheetJson } from "cytoscape";

import { folderColour } from "./theme";

// How the map looks (docs/nodex/DESIGN.md «Mapa»): Cytoscape's stylesheet, built from the inks the page's tokens give.

/** The theme's inks, read off the page (app/theme.css). `island` names every outline in one ink on light; `darken` (0 to 1) mixes the points toward `ink`. */
export type Ink = { line: string; accent: string; ink: string; body: string; island: string; darken: number; sans: string; display: string };

/** A point's radius: 6 plus 3 per root of its links, at most 22 (17 on the phone). */
export const pointRadius = (degree: number, compact: boolean) => (compact ? Math.min(5 + 2.5 * Math.sqrt(degree), 17) : Math.min(6 + 3 * Math.sqrt(degree), 22));

// A title is drawn at 13 px, shrinking to 10 px zoomed out (map-labels.ts); the layout keeps it room at `TITLE_ROOM`
// map units, so from about half the size on, a drawn title fits the room its folder made for it.
export const TITLE_SIZE = 13;
export const TITLE_ROOM = 22;
export const FOLDER_SIZE = 11;

// `hex` moved `t` of the way toward `to`, both "#rrggbb".
const mix = (hex: string, to: string, t: number) => {
  if (t <= 0 || !/^#[0-9a-f]{6}$/i.test(to)) return hex;
  const [a, b] = [parseInt(hex.slice(1), 16), parseInt(to.slice(1), 16)];
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, "0")}`;
};

export function mapStyle(ink: Ink, compact: boolean): StylesheetJson {
  const point = (node: NodeSingular) => mix(folderColour(node.data("folder")), ink.ink, ink.darken);
  const size = (node: NodeSingular) => 2 * pointRadius(node.data("degree"), compact);
  return [
    {
      selector: "node.note",
      style: {
        width: size,
        height: size,
        "background-color": point,
        "underlay-color": point,
        "underlay-opacity": 0.18,
        "underlay-padding": 4,
        "underlay-shape": "ellipse",
        // The title is drawn by map-labels.ts at a steady size; here it only reserves its room in the layout and the outline.
        label: "data(label)",
        "text-opacity": 0,
        "font-size": TITLE_ROOM,
        "font-family": ink.sans,
        "text-halign": "right",
        "text-valign": "center",
        "text-margin-x": 6,
      },
    },
    {
      // A folder only holds room here: its blob is drawn by map-hulls.ts and its name by map-labels.ts.
      selector: "node.folder",
      style: {
        // A folder is only the layout's container: it takes no press, tap or drag, so a drag inside an outline pans the map
        // like one on the empty field, and nothing marks it when pressed. The notes inside keep their own events.
        events: "no",
        "background-opacity": 0,
        "border-width": 0,
        padding: "20px",
        label: "data(label)",
        "text-opacity": 0,
        "font-family": ink.display,
        "font-weight": 600,
        "font-size": 16,
        "text-valign": "top",
        "text-halign": "center",
      },
    },
    // Cytoscape draws a dark disc where the field is pressed, to show a pan began; the map moves under the pointer instead.
    // Its types mark every core property required, so the one set here is cast.
    { selector: "core", style: { "active-bg-opacity": 0 } as Css.Core },
    // Cytoscape darkens a pressed note or line; the map marks a choice its own way.
    { selector: "node.note:active, edge:active", style: { "overlay-opacity": 0 } },
    { selector: "edge", style: { "curve-style": "haystack", "haystack-radius": 0, width: 1, "line-color": ink.line, opacity: 0.8 } },
    // A selection fades what is not beside it; the diary stays dimmed unless it is beside the selected note.
    { selector: ".faded", style: { opacity: 0.5 } },
    { selector: "edge.faded", style: { opacity: 0.2 } },
    { selector: ".diary", style: { opacity: 0.3 } },
    // A link across folders stays faint unless its note is chosen or under the pointer.
    { selector: "edge.across", style: { opacity: 0.12 } },
    { selector: "edge.across.faded", style: { opacity: 0.04 } },
    { selector: "edge.hot, edge.lit", style: { width: 2, "line-color": ink.accent, opacity: 0.95, "z-index": 10 } },
    { selector: ".near", style: { opacity: 1 } },
    { selector: "node.chosen", style: { "underlay-opacity": 0.45, "underlay-padding": 9, "border-width": 6, "border-color": "#ffffff", "border-opacity": 0.14 } },
  ];
}
