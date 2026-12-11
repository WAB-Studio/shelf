"use client";

import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { Minus, Plus, Scan } from "lucide-react";

import type { MapEdge, MapNode } from "@/lib/map/graph";
import type { Point, Positions } from "@/lib/map/layout";
import { drawScene, fitView, hitTest, type Ink, mapInsets, radiusOf, type Scene, type View } from "./map-draw";
import styles from "./map.module.css";

const PHONE = 700;

// Reads the app's fonts off the canvas itself, so the drawing wears the same faces as the DOM.
function fontsOf(canvas: HTMLCanvasElement) {
  const style = getComputedStyle(canvas);
  return { sans: style.fontFamily, display: style.getPropertyValue("--font-display").trim() || style.fontFamily };
}

// Reads the theme's inks off the canvas too, so the drawing follows light and dark (app/theme.css).
function inkOf(canvas: HTMLCanvasElement): Ink {
  const style = getComputedStyle(canvas);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return { line: read("--cb-map-line"), accent: read("--cb-accent"), ink: read("--cb-ink"), body: read("--cb-body"), pendingText: read("--cb-map-pending"), island: read("--cb-map-island"), darken: (parseFloat(read("--cb-map-point-darken")) || 0) / 100 };
}

// Keeps the canvas's backing store at its CSS size times the pixel ratio and calls `onSize` after each change.
function useSized(ref: RefObject<HTMLCanvasElement | null>, onSize: (width: number, height: number) => void) {
  const latest = useRef(onSize);
  useEffect(() => {
    latest.current = onSize;
  });
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => {
      const { width, height } = canvas.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      latest.current(width, height);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [ref]);
}

// The note card or sheet over the canvas (marked `data-map-cover`), in canvas pixels, with a little air round it.
function coverOf(canvas: HTMLCanvasElement) {
  const card = canvas.parentElement?.parentElement?.querySelector("[data-map-cover]");
  if (!card) return null;
  const [box, over] = [canvas.getBoundingClientRect(), card.getBoundingClientRect()];
  return { x0: over.left - box.left - 12, y0: over.top - box.top - 12, x1: over.right - box.left + 12, y1: over.bottom - box.top + 12 };
}

function paint(canvas: HTMLCanvasElement, scene: Omit<Scene, "fonts" | "width" | "height" | "compact">) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const ratio = canvas.width / Math.max(canvas.getBoundingClientRect().width, 1);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const width = canvas.width / ratio;
  drawScene(ctx, { ...scene, width, height: canvas.height / ratio, compact: width < PHONE, fonts: fontsOf(canvas), ink: inkOf(canvas) });
}

type MapCanvasProps = {
  label: string;
  nodes: MapNode[];
  edges: MapEdge[];
  positions: Positions;
  selectedId: string | null;
  groups: boolean;
  rootName: string;
  zoomIn: string;
  zoomOut: string;
  fit: string;
  onSelect: (id: string | null) => void;
  onDrop: (id: string, at: Point) => void;
};

/**
 * The whole map on one `<canvas>` (RNC-09). Drag a point to move it, drag the field to pan, the wheel, a pinch and the buttons
 * zoom; everything a keyboard needs lives in the DOM around it.
 */
export function MapCanvas(props: MapCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({
    view: { x: 0, y: 0, k: 1 } as View,
    positions: props.positions,
    props,
    fitted: false,
    fitK: 1,
    frame: 0,
    drag: null as null | { id: string | null; x: number; y: number; moved: boolean },
    // The fingers down, and while two are the pinch: their distance and middle.
    pointers: new Map<number, Point>(),
    pinch: null as null | { distance: number; x: number; y: number },
    glide: 0,
  });

  const draw = () => {
    cancelAnimationFrame(live.current.frame);
    live.current.frame = requestAnimationFrame(() => {
      const { props: p, view, positions, fitK } = live.current;
      if (ref.current) paint(ref.current, { nodes: p.nodes, edges: p.edges, positions, selectedId: p.selectedId, groups: p.groups, view, fitK, rootName: p.rootName, cover: coverOf(ref.current) });
    });
  };
  const fit = () => {
    const canvas = ref.current;
    if (!canvas) return;
    const { width, height } = canvas.getBoundingClientRect();
    live.current.view = fitView(live.current.props.nodes, live.current.positions, width, height, mapInsets(width), live.current.props.rootName);
    live.current.fitK = live.current.view.k;
    draw();
  };
  // Moves the view to `to` over a moment, so a jump to the chosen note reads as a pan.
  const glideTo = (to: View) => {
    cancelAnimationFrame(live.current.glide);
    const from = live.current.view;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min((now - start) / 220, 1);
      const ease = 1 - (1 - t) ** 3;
      live.current.view = { x: from.x + (to.x - from.x) * ease, y: from.y + (to.y - from.y) * ease, k: from.k + (to.k - from.k) * ease };
      draw();
      if (t < 1) live.current.glide = requestAnimationFrame(step);
    };
    live.current.glide = requestAnimationFrame(step);
  };
  // Brings the chosen point and its neighbours into the free area: inside the panels and clear of the card. The view
  // pans only as far as that takes, and zooms out (never past half) when they do not fit.
  const reveal = () => {
    const canvas = ref.current;
    const { props: p, view, positions } = live.current;
    const node = p.nodes.find((candidate) => candidate.id === p.selectedId);
    if (!canvas || !node || !positions[node.id]) return;
    const { width, height } = canvas.getBoundingClientRect();
    const inset = mapInsets(width);
    const cover = coverOf(canvas);
    const free = { x0: inset.left, y0: inset.top, x1: width - inset.right, y1: height - inset.bottom };
    if (cover) {
      if (width < PHONE) free.y1 = Math.min(free.y1, cover.y0);
      else free.x1 = Math.min(free.x1, cover.x0);
    }
    const compact = width < PHONE;
    const pad = 24;
    const mine = positions[node.id];
    const ring = [node, ...node.neighbours.flatMap((id) => p.nodes.find((candidate) => candidate.id === id) ?? [])].filter((n) => positions[n.id]);
    const reach = (n: (typeof ring)[number]) => Math.max(radiusOf(n, compact) * view.k, 10) + pad;
    const xs = ring.flatMap((n) => [positions[n.id].x * view.k + view.x - reach(n), positions[n.id].x * view.k + view.x + reach(n)]);
    const ys = ring.flatMap((n) => [positions[n.id].y * view.k + view.y - reach(n), positions[n.id].y * view.k + view.y + reach(n)]);
    const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    const factor = Math.min(1, Math.max(0.5, Math.min((free.x1 - free.x0) / (box.x1 - box.x0), (free.y1 - free.y0) / (box.y1 - box.y0))));
    const [ax, ay] = [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2];
    const scaled = { x0: ax + (box.x0 - ax) * factor, x1: ax + (box.x1 - ax) * factor, y0: ay + (box.y0 - ay) * factor, y1: ay + (box.y1 - ay) * factor };
    // Where the chosen point itself lands after the scaling: it wins when the rest does not fit.
    const [px, py] = [ax + (mine.x * view.k + view.x - ax) * factor, ay + (mine.y * view.k + view.y - ay) * factor];
    const slide = (lo: number, hi: number, from: number, to: number, pointAt: number) => {
      if (from >= lo - 0.5 && to <= hi + 0.5) return 0;
      const [a, b] = to - from <= hi - lo ? [lo - from, hi - to] : [lo - (pointAt - pad), hi - (pointAt + pad)];
      return Math.min(Math.max(0, Math.min(a, b)), Math.max(a, b));
    };
    const [dx, dy] = [slide(free.x0, free.x1, scaled.x0, scaled.x1, px), slide(free.y0, free.y1, scaled.y0, scaled.y1, py)];
    if (factor === 1 && dx === 0 && dy === 0) return;
    const k = view.k * factor;
    glideTo({ k, x: ax + (view.x - ax) * factor + dx, y: ay + (view.y - ay) * factor + dy });
  };
  const zoom = (factor: number, cx: number, cy: number) => {
    const { view } = live.current;
    const k = Math.min(4, Math.max(0.1, view.k * factor));
    live.current.view = { k, x: cx - ((cx - view.x) / view.k) * k, y: cy - ((cy - view.y) / view.k) * k };
    draw();
  };
  const zoomCentre = (factor: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (box) zoom(factor, box.width / 2, box.height / 2);
  };

  useEffect(() => {
    live.current.props = props;
    if (!live.current.drag) live.current.positions = props.positions;
    draw();
  });

  useEffect(() => {
    if (props.selectedId) reveal();
    // `reveal` reads only refs; it runs when the chosen note changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.selectedId]);

  // The system's light or dark flips the class on <html> (app/layout.tsx) first; the map then repaints in the new inks.
  useEffect(() => {
    const scheme = matchMedia("(prefers-color-scheme: light)");
    scheme.addEventListener("change", draw);
    return () => scheme.removeEventListener("change", draw);
    // `draw` reads only refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useSized(ref, () => {
    if (!live.current.fitted) {
      live.current.fitted = true;
      fit();
    } else draw();
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      cancelAnimationFrame(live.current.glide);
      const box = canvas.getBoundingClientRect();
      zoom(Math.exp(-event.deltaY * 0.0015), event.clientX - box.left, event.clientY - box.top);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
    // `zoom` reads only refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const scene = (): Scene => {
    const box = ref.current!.getBoundingClientRect();
    const { props: p, view, positions } = live.current;
    return { nodes: p.nodes, edges: p.edges, positions, selectedId: p.selectedId, groups: p.groups, view, rootName: p.rootName, cover: null, width: box.width, height: box.height, compact: box.width < PHONE, fonts: { sans: "", display: "" } };
  };
  const local = (event: ReactPointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const at = local(event);
    cancelAnimationFrame(live.current.glide);
    event.currentTarget.setPointerCapture(event.pointerId);
    const { pointers } = live.current;
    pointers.set(event.pointerId, at);
    if (pointers.size === 2) {
      // A second finger turns the touch into a pinch: nothing is dragged or selected by the first.
      const [a, b] = [...pointers.values()];
      live.current.pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      live.current.drag = null;
      live.current.positions = live.current.props.positions;
      draw();
      return;
    }
    live.current.drag = { id: hitTest(scene(), at.x, at.y), ...at, moved: false };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const { pointers, pinch } = live.current;
    const at = local(event);
    if (pointers.has(event.pointerId)) pointers.set(event.pointerId, at);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const [distance, x, y] = [Math.hypot(a.x - b.x, a.y - b.y), (a.x + b.x) / 2, (a.y + b.y) / 2];
      if (distance > 0 && pinch.distance > 0) {
        const { view } = live.current;
        const k = Math.min(4, Math.max(0.1, view.k * (distance / pinch.distance)));
        // Zooms about the fingers' middle and follows it as it moves.
        live.current.view = { k, x: x - ((pinch.x - view.x) / view.k) * k, y: y - ((pinch.y - view.y) / view.k) * k };
        draw();
      }
      live.current.pinch = { distance, x, y };
      return;
    }
    const drag = live.current.drag;
    if (!drag) return;
    const [mx, my] = [at.x - drag.x, at.y - drag.y];
    if (!drag.moved && Math.hypot(mx, my) < 4) return;
    drag.moved = true;
    const { view } = live.current;
    if (drag.id) live.current.positions = { ...live.current.positions, [drag.id]: { x: (at.x - view.x) / view.k, y: (at.y - view.y) / view.k } };
    else live.current.view = { ...view, x: view.x + mx, y: view.y + my };
    [drag.x, drag.y] = [at.x, at.y];
    draw();
  };
  const lift = (event: ReactPointerEvent) => {
    live.current.pointers.delete(event.pointerId);
    if (live.current.pointers.size < 2) live.current.pinch = null;
  };
  const onPointerCancel = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    lift(event);
    live.current.drag = null;
    live.current.positions = live.current.props.positions;
    draw();
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    lift(event);
    const drag = live.current.drag;
    live.current.drag = null;
    if (!drag) return;
    const { props: p, positions } = live.current;
    if (drag.id && drag.moved) p.onDrop(drag.id, positions[drag.id]);
    else if (!drag.moved) p.onSelect(drag.id);
  };

  return (
    <div className={styles.field}>
      <canvas ref={ref} className={styles.canvas} role="img" aria-label={props.label} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} />
      <div className={styles.zoom}>
        <button type="button" className={styles.zoomButton} aria-label={props.zoomIn} title={props.zoomIn} onClick={() => zoomCentre(1.3)}>
          <Plus size={18} />
        </button>
        <button type="button" className={styles.zoomButton} aria-label={props.zoomOut} title={props.zoomOut} onClick={() => zoomCentre(1 / 1.3)}>
          <Minus size={18} />
        </button>
        <button type="button" className={styles.zoomButton} aria-label={props.fit} title={props.fit} onClick={fit}>
          <Scan size={18} />
        </button>
      </div>
    </div>
  );
}
