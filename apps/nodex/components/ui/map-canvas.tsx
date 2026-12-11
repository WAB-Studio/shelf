"use client";

import { useEffect, useRef } from "react";
import type { Core, EdgeSingular, LayoutOptions } from "cytoscape";
import { Minus, Plus, Scan } from "lucide-react";

import { labelOrder, mapElements } from "@/lib/map/elements";
import type { MapEdge, MapNode } from "@/lib/map/graph";
import type { Point, Positions } from "@/lib/map/positions";
import { readMapView, writeMapView } from "@/lib/map/view";
import { drawHulls, type Hull, hullsOf } from "./map-hulls";
import { packMap } from "./map-pack";
import { type Box, drawLabels } from "./map-labels";
import { type Ink, mapStyle } from "./map-style";
import styles from "./map.module.css";

const PHONE = 700;
const ZOOM = { min: 0.1, max: 4 };

// Cytoscape and fCoSE load with the map alone, the first time it opens.
let library: Promise<typeof import("cytoscape")> | null = null;
function loadCytoscape() {
  library ??= Promise.all([import("cytoscape"), import("cytoscape-fcose")]).then(([{ default: cytoscape }, { default: fcose }]) => {
    cytoscape.use(fcose);
    return cytoscape;
  });
  return library;
}

// The panels over the map: the zoom at the right, the search on top and, on a phone, the bar below. The search sits in
// this same free area (map.module.css `.top`), so the search, the fit and the window share one centre.
const insetsOf = (width: number) => (width < PHONE ? { top: 84, right: 64, bottom: 112, left: 20 } : { top: 88, right: 104, bottom: 88, left: 32 });

// Reads the theme's inks and the app's fonts off the page (app/theme.css), so the map follows light and dark.
function inkOf(element: HTMLElement): Ink {
  const style = getComputedStyle(element);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return {
    line: read("--cb-map-line"),
    accent: read("--cb-accent"),
    ink: read("--cb-ink"),
    body: read("--cb-body"),
    island: read("--cb-map-island"),
    darken: (parseFloat(read("--cb-map-point-darken")) || 0) / 100,
    sans: style.fontFamily,
    display: read("--font-display") || style.fontFamily,
  };
}

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * RC-103: fCoSE with every folder a compound, so each outline stays compact and its subfolders packed inside it. fCoSE
 * draws on Math.random; it runs against a fixed seed here, so the same notes give the same map. A dragged note stays put.
 */
const sameFolder = (edge: EdgeSingular) => edge.source().data("parent") === edge.target().data("parent");

export function layoutMap(cy: Core, saved: Positions) {
  const fixed = Object.entries(saved).filter(([id]) => cy.getElementById(id).nonempty()).map(([nodeId, position]) => ({ nodeId, position }));
  const random = Math.random;
  Math.random = seeded(1);
  try {
    const options = {
      name: "fcose",
      // The finer pass costs seconds past a few hundred notes; a big map takes the quicker one.
      quality: cy.nodes().length > 400 ? "default" : "proof",
      randomize: true,
      animate: false,
      fit: false,
      nodeDimensionsIncludeLabels: true,
      // Notes with no links float loose in their folder, not in rows.
      tile: false,
      // A link inside a folder pulls hard and short; one across folders only gently, so it never drags outlines into each other.
      idealEdgeLength: (edge: EdgeSingular) => (sameFolder(edge) ? 60 : 200),
      edgeElasticity: (edge: EdgeSingular) => (sameFolder(edge) ? 0.45 : 0.02),
      nodeRepulsion: 5000,
      nestingFactor: 0.1,
      gravity: 1,
      gravityCompound: 4,
      gravityRangeCompound: 1.5,
      numIter: 2500,
      ...(fixed.length > 0 && { fixedNodeConstraint: fixed }),
    };
    cy.layout(options as unknown as LayoutOptions).run();
  } finally {
    Math.random = random;
  }
  packMap(cy, new Set(Object.keys(saved)));
}

// The note card or sheet over the map (marked `data-map-cover`), in map pixels, with a little air round it.
function coverOf(element: HTMLElement): Box | null {
  const card = element.parentElement?.parentElement?.querySelector("[data-map-cover]");
  if (!card) return null;
  const [box, over] = [element.getBoundingClientRect(), card.getBoundingClientRect()];
  return { x0: over.left - box.left - 12, y0: over.top - box.top - 12, x1: over.right - box.left + 12, y1: over.bottom - box.top + 12 };
}

/** The view that shows every outline and point inside the panels; a map of one to three notes is not blown up. */
export function fitMap(cy: Core) {
  const [width, height] = [cy.width(), cy.height()];
  const inset = insetsOf(width);
  const box = cy.elements().boundingBox({});
  if (box.w === 0 || width === 0) return;
  const [roomX, roomY] = [Math.max(width - inset.left - inset.right, 40), Math.max(height - inset.top - inset.bottom, 40)];
  const zoom = Math.min(cy.nodes(".note").length <= 3 ? 1.2 : 2, Math.max(ZOOM.min, Math.min(roomX / box.w, roomY / box.h)));
  cy.viewport({ zoom, pan: { x: inset.left + roomX / 2 - ((box.x1 + box.x2) / 2) * zoom, y: inset.top + roomY / 2 - ((box.y1 + box.y2) / 2) * zoom } });
}

// The view the person left before a reload; a first visit, or a map that changed so much that the kept view would
// show no note, fits the whole map instead.
function restoreView(cy: Core) {
  const view = readMapView();
  if (view) {
    cy.viewport(view);
    const { x1, x2, y1, y2 } = cy.extent();
    const shows = cy
      .nodes(".note")
      .toArray()
      .some((node) => {
        const { x, y } = node.position();
        return x >= x1 && x <= x2 && y >= y1 && y <= y2;
      });
    if (shows) return;
  }
  fitMap(cy);
}

// Brings the chosen note and its neighbours into the free area, clear of the card: the view pans only as far as that
// takes, and zooms out (never past half) when they do not fit.
function reveal(cy: Core, id: string, element: HTMLElement) {
  const node = cy.getElementById(id);
  if (node.empty()) return;
  const [width, height] = [cy.width(), cy.height()];
  const inset = insetsOf(width);
  const free = { x0: inset.left, y0: inset.top, x1: width - inset.right, y1: height - inset.bottom };
  const cover = coverOf(element);
  if (cover) {
    if (width < PHONE) free.y1 = Math.min(free.y1, cover.y0);
    else free.x1 = Math.min(free.x1, cover.x0);
  }
  const pad = 24;
  const ring = node.closedNeighborhood(".note").renderedBoundingBox({ includeLabels: false });
  const box = { x0: ring.x1 - pad, x1: ring.x2 + pad, y0: ring.y1 - pad, y1: ring.y2 + pad };
  const factor = Math.min(1, Math.max(0.5, Math.min((free.x1 - free.x0) / (box.x1 - box.x0), (free.y1 - free.y0) / (box.y1 - box.y0))));
  const [ax, ay] = [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2];
  const scale = (v: number, a: number) => a + (v - a) * factor;
  const mine = node.renderedPosition();
  // When the ring does not fit, the chosen note itself wins.
  const slide = (lo: number, hi: number, from: number, to: number, at: number) => {
    if (from >= lo - 0.5 && to <= hi + 0.5) return 0;
    const [a, b] = to - from <= hi - lo ? [lo - from, hi - to] : [lo - (at - pad), hi - (at + pad)];
    return Math.min(Math.max(0, Math.min(a, b)), Math.max(a, b));
  };
  const dx = slide(free.x0, free.x1, scale(box.x0, ax), scale(box.x1, ax), scale(mine.x, ax));
  const dy = slide(free.y0, free.y1, scale(box.y0, ay), scale(box.y1, ay), scale(mine.y, ay));
  if (factor === 1 && dx === 0 && dy === 0) return;
  const pan = cy.pan();
  cy.stop().animate({ zoom: cy.zoom() * factor, pan: { x: scale(pan.x, ax) + dx, y: scale(pan.y, ay) + dy } }, { duration: 220, easing: "ease-out-cubic" });
}

type MapCanvasProps = {
  label: string;
  nodes: MapNode[];
  edges: MapEdge[];
  saved: Positions;
  selectedId: string | null;
  rootName: string;
  zoomIn: string;
  zoomOut: string;
  fit: string;
  onSelect: (id: string | null) => void;
  onDrop: (id: string, at: Point) => void;
};

/**
 * The map (RC-104, RC-101, RC-102, RNC-09): Cytoscape draws the points and lines; the folders' blobs go on a canvas under it, the names and titles on one over it.
 * Drag a point to move it, drag the field to pan; the wheel, a pinch and the buttons zoom. Everything a keyboard needs
 * lives in the DOM around it.
 */
export function MapCanvas(props: MapCanvasProps) {
  const graphRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLCanvasElement>(null);
  const hullsRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ cy: null as Core | null, props, hovered: null as string | null, order: [] as string[], ink: null as Ink | null, frame: 0, hulls: null as Hull[] | null });

  const paintLabels = () => {
    cancelAnimationFrame(live.current.frame);
    live.current.frame = requestAnimationFrame(() => {
      const { cy, props: p, hovered, order, ink } = live.current;
      const canvas = labelsRef.current;
      if (!cy || !canvas || !ink || !hullsRef.current) return;
      // The blobs are measured again only after a point moves.
      const hulls = (live.current.hulls ??= hullsOf(cy));
      drawHulls(cy, hullsRef.current, hulls);
      const near = new Set(p.selectedId ? [p.selectedId, ...(p.nodes.find((node) => node.id === p.selectedId)?.neighbours ?? [])] : []);
      drawLabels(cy, canvas, { order, selectedId: p.selectedId, hoveredId: hovered, near, cover: coverOf(canvas), ink, hulls });
    });
  };

  // Marks the chosen note, its neighbours and its lines; the rest fades.
  const mark = (cy: Core, id: string | null) => {
    cy.batch(() => {
      cy.elements().removeClass("chosen near faded hot");
      const node = id ? cy.getElementById(id) : null;
      if (!node || node.empty()) return;
      const ring = node.closedNeighborhood();
      cy.$(".note, edge").not(ring).addClass("faded");
      ring.nodes().addClass("near");
      node.connectedEdges().addClass("hot");
      node.addClass("chosen");
    });
  };

  useEffect(() => {
    live.current.props = props;
  });

  useEffect(() => {
    const element = graphRef.current;
    if (!element) return;
    const state = live.current;
    let cy: Core | null = null;
    let cancelled = false;
    void loadCytoscape().then((cytoscape) => {
      if (cancelled) return;
      const p = live.current.props;
      const ink = inkOf(element);
      live.current.ink = ink;
      live.current.order = labelOrder(p.nodes);
      cy = cytoscape({
        container: element,
        elements: mapElements(p.nodes, p.edges, p.rootName),
        style: mapStyle(ink, element.clientWidth < PHONE),
        minZoom: ZOOM.min,
        maxZoom: ZOOM.max,
        boxSelectionEnabled: false,
        autounselectify: true,
      });
      live.current.cy = cy;
      cy.nodes(".folder").ungrabify();
      layoutMap(cy, p.saved);
      restoreView(cy);
      mark(cy, p.selectedId);
      cy.on("render", paintLabels);
      cy.on("viewport", () => cy && writeMapView({ zoom: cy.zoom(), pan: { ...cy.pan() } }));
      cy.on("position", "node.note", () => (live.current.hulls = null));
      cy.on("tap", (event) => live.current.props.onSelect(event.target !== cy && event.target.hasClass("note") ? event.target.id() : null));
      cy.on("dragfree", "node.note", (event) => live.current.props.onDrop(event.target.id(), { ...event.target.position() }));
      cy.on("mouseover", "node.note", (event) => {
        live.current.hovered = event.target.id();
        event.target.connectedEdges().addClass("lit");
        paintLabels();
      });
      cy.on("mouseout", "node.note", (event) => {
        live.current.hovered = null;
        event.target.connectedEdges().removeClass("lit");
        paintLabels();
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(state.frame);
      cy?.destroy();
      state.cy = null;
    };
    // The map is built again only when its notes or links change.
  }, [props.nodes, props.edges]);

  useEffect(() => {
    const cy = live.current.cy;
    if (!cy || !graphRef.current) return;
    mark(cy, props.selectedId);
    if (props.selectedId) reveal(cy, props.selectedId, graphRef.current);
    paintLabels();
    // `reveal` and `paintLabels` read only refs; they run when the chosen note changes.
  }, [props.selectedId]);

  // A chosen theme or the system's flips the class on <html> (lib/theme.ts); the map then takes the new inks.
  useEffect(() => {
    const watch = new MutationObserver(() => {
      const { cy } = live.current;
      if (!cy || !graphRef.current) return;
      live.current.ink = inkOf(graphRef.current);
      cy.style(mapStyle(live.current.ink, cy.width() < PHONE));
      paintLabels();
    });
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => watch.disconnect();
  }, []);

  // Keeps the blobs' and titles' canvases at their CSS size times the pixel ratio.
  useEffect(() => {
    const canvas = labelsRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => {
      const { width, height } = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      for (const each of [canvas, hullsRef.current]) if (each) [each.width, each.height] = [Math.round(width * ratio), Math.round(height * ratio)];
      live.current.cy?.resize();
      paintLabels();
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  const zoomBy = (factor: number) => {
    const cy = live.current.cy;
    if (cy) cy.stop().zoom({ level: Math.min(ZOOM.max, Math.max(ZOOM.min, cy.zoom() * factor)), renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  };

  return (
    <div className={styles.field}>
      <canvas ref={hullsRef} className={styles.labels} aria-hidden="true" />
      <div ref={graphRef} className={styles.graph} role="img" aria-label={props.label} />
      <canvas ref={labelsRef} className={styles.labels} aria-hidden="true" />
      <div className={styles.zoom}>
        <button type="button" className={styles.zoomButton} aria-label={props.zoomIn} title={props.zoomIn} onClick={() => zoomBy(1.3)}>
          <Plus size={18} />
        </button>
        <button type="button" className={styles.zoomButton} aria-label={props.zoomOut} title={props.zoomOut} onClick={() => zoomBy(1 / 1.3)}>
          <Minus size={18} />
        </button>
        <button type="button" className={styles.zoomButton} aria-label={props.fit} title={props.fit} onClick={() => live.current.cy && fitMap(live.current.cy)}>
          <Scan size={18} />
        </button>
      </div>
    </div>
  );
}
