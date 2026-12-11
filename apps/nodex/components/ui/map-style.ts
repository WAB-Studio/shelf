import type { NodeSingular, StylesheetJson } from "cytoscape";

import { folderColour } from "./theme";

// How the map looks (docs/nodex/DESIGN.md «Mapa»): Cytoscape's stylesheet, built from the inks the page's tokens give.

/** The theme's inks, read off the page (app/theme.css). `island` names every outline in one ink on light; `darken` (0 to 1) mixes the points toward `ink`. */
export type Ink = { line: string; accent: string; ink: string; body: string; island: string; darken: number; sans: string; display: string };

/** A point's radius: 6 plus 3 per root of its links, at most 22 (17 on the phone). */
export const pointRadius = (degree: number, compact: boolean) => (compact ? Math.min(5 + 2.5 * Math.sqrt(degree), 17) : Math.min(6 + 3 * Math.sqrt(degree), 22));

// The size titles are reserved at in the layout and drawn at on screen (map-labels.ts).
export const TITLE_SIZE = 13;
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
  const nested = (node: NodeSingular) => node.data("depth") > 0;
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
        "font-size": TITLE_SIZE,
        "font-family": ink.sans,
        "text-halign": "right",
        "text-valign": "center",
        "text-margin-x": 6,
      },
    },
    {
      selector: "node.folder",
      style: {
        shape: "round-rectangle",
        "corner-radius": "36px",
        padding: "22px",
        "background-color": (node: NodeSingular) => folderColour(node.data("folder")),
        "background-opacity": (node: NodeSingular) => (nested(node) ? 0.07 : 0.1),
        "border-color": (node: NodeSingular) => folderColour(node.data("folder")),
        "border-opacity": (node: NodeSingular) => (nested(node) ? 0.38 : 0.5),
        "border-width": (node: NodeSingular) => (nested(node) ? 1 : 1.5),
        // The name is drawn by map-labels.ts; here it only keeps a band free above the outline.
        label: "data(label)",
        "text-opacity": 0,
        "font-family": ink.display,
        "font-weight": 600,
        "font-size": 16,
        "text-valign": "top",
        "text-halign": "center",
      },
    },
    { selector: "edge", style: { "curve-style": "haystack", "haystack-radius": 0, width: 1, "line-color": ink.line, opacity: 0.8 } },
    // A selection fades what is not beside it; the diary stays dimmed unless it is beside the selected note.
    { selector: ".faded", style: { opacity: 0.5 } },
    { selector: "edge.faded", style: { opacity: 0.2 } },
    { selector: ".diary", style: { opacity: 0.3 } },
    { selector: "edge.hot", style: { width: 2, "line-color": ink.accent, opacity: 0.95, "z-index": 10 } },
    { selector: ".near", style: { opacity: 1 } },
    { selector: "node.chosen", style: { "underlay-opacity": 0.45, "underlay-padding": 9, "border-width": 6, "border-color": "#ffffff", "border-opacity": 0.14 } },
  ];
}
