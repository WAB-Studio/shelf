"use client";

import { useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { Minus, Plus, Scan } from "lucide-react";

import type { MapEdge, MapNode } from "@/lib/map/graph";
import { layout, type Point, type Positions } from "@/lib/map/layout";
import { drawScene, fitView, hitTest, type Scene, type View } from "./map-draw";
import styles from "./map.module.css";

const PHONE = 700;

// Reads the app's fonts off the canvas itself, so the drawing wears the same faces as the DOM.
function fontsOf(canvas: HTMLCanvasElement) {
  const style = getComputedStyle(canvas);
  return { sans: style.fontFamily, display: style.getPropertyValue("--font-display").trim() || style.fontFamily };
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

function paint(canvas: HTMLCanvasElement, scene: Omit<Scene, "fonts" | "width" | "height" | "compact">) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const ratio = canvas.width / Math.max(canvas.getBoundingClientRect().width, 1);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const width = canvas.width / ratio;
  drawScene(ctx, { ...scene, width, height: canvas.height / ratio, compact: width < PHONE, fonts: fontsOf(canvas) });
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
 * The whole map on one `<canvas>` (RNC-09). Drag a point to move it, drag the field to pan, wheel and the buttons
 * zoom; everything a keyboard needs lives in the DOM around it.
 */
export function MapCanvas(props: MapCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({
    view: { x: 0, y: 0, k: 1 } as View,
    positions: props.positions,
    props,
    fitted: false,
    frame: 0,
    drag: null as null | { id: string | null; x: number; y: number; moved: boolean },
  });

  const draw = () => {
    cancelAnimationFrame(live.current.frame);
    live.current.frame = requestAnimationFrame(() => {
      const { props: p, view, positions } = live.current;
      if (ref.current) paint(ref.current, { nodes: p.nodes, edges: p.edges, positions, selectedId: p.selectedId, groups: p.groups, view, rootName: p.rootName });
    });
  };
  const fit = () => {
    const canvas = ref.current;
    if (!canvas) return;
    const { width, height } = canvas.getBoundingClientRect();
    live.current.view = fitView(live.current.positions, live.current.props.nodes.map((node) => node.id), width, height);
    draw();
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
    return { nodes: p.nodes, edges: p.edges, positions, selectedId: p.selectedId, groups: p.groups, view, rootName: p.rootName, width: box.width, height: box.height, compact: box.width < PHONE, fonts: { sans: "", display: "" } };
  };
  const local = (event: ReactPointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const at = local(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    live.current.drag = { id: hitTest(scene(), at.x, at.y), ...at, moved: false };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = live.current.drag;
    if (!drag) return;
    const at = local(event);
    const [mx, my] = [at.x - drag.x, at.y - drag.y];
    if (!drag.moved && Math.hypot(mx, my) < 4) return;
    drag.moved = true;
    const { view } = live.current;
    if (drag.id) live.current.positions = { ...live.current.positions, [drag.id]: { x: (at.x - view.x) / view.k, y: (at.y - view.y) / view.k } };
    else live.current.view = { ...view, x: view.x + mx, y: view.y + my };
    [drag.x, drag.y] = [at.x, at.y];
    draw();
  };
  const onPointerCancel = () => {
    live.current.drag = null;
    live.current.positions = live.current.props.positions;
    draw();
  };
  const onPointerUp = () => {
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

/** A note and its neighbours, their islands behind (RC-35). A still picture: the screen around it opens the note. */
export function LocalMap({ label, nodes, edges, selectedId, rootName }: { label: string; nodes: MapNode[]; edges: MapEdge[]; selectedId: string; rootName: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const positions = useMemo(() => layout({ nodes, edges }), [nodes, edges]);
  const redraw = () => {
    const canvas = ref.current;
    if (!canvas) return;
    const { width, height } = canvas.getBoundingClientRect();
    paint(canvas, { nodes, edges, positions, selectedId, groups: true, rootName, view: fitView(positions, nodes.map((node) => node.id), width, height, 70) });
  };
  useSized(ref, redraw);
  useEffect(redraw);
  return <canvas ref={ref} className={styles.local} role="img" aria-label={label} />;
}
