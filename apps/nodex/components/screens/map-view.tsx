"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";

import { saveLayout } from "@/app/actions/save-layout";
import {
  Brand,
  ButtonLink,
  CardLead,
  CardTitle,
  ChipRow,
  Figure,
  Figures,
  FolderChip,
  LinkChip,
  MapBottom,
  MapCanvas,
  MapCard,
  MapSearch,
  MapStage,
  MapTop,
  Text,
} from "@/components/ui";
import { type Graph } from "@/lib/map/graph";
import { NEXUS_URL } from "@/lib/nexus";
import { layout, type Point, type Positions } from "@/lib/map/layout";

const MAX_RESULTS = 6;

// «Mapa» (RC-67, RC-69, RC-34): the canvas, and the search, the card around it as DOM, so a keyboard reaches them.
export function MapView({ graph, saved }: { graph: Graph; saved: Positions }) {
  const t = useTranslations("map");
  const format = useFormatter();
  // A phone arranges the folders tall to fill its screen and keeps nothing: the saved map is the one made for a wide window.
  const [phone] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 699px)").matches);
  // Where the person left each note, plus what a drag adds; the layout places only the notes missing from it.
  const [known, setKnown] = useState(phone ? {} : saved);
  const positions = useMemo(
    () => layout({ nodes: graph.nodes, edges: graph.edges, saved: known, aspect: phone ? window.innerWidth / window.innerHeight : undefined }),
    [graph.nodes, graph.edges, known, phone],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [saveFailed, setSaveFailed] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // Saves every note whose place the server lacks: a new note the layout placed, a point just dropped.
  const synced = useRef(saved);
  const latestSave = useRef(0);
  useEffect(() => {
    if (phone) return;
    const dirty = Object.fromEntries(
      graph.nodes.filter((node) => node.folder !== null && (synced.current[node.id]?.x !== positions[node.id].x || synced.current[node.id]?.y !== positions[node.id].y)).map((node) => [node.id, positions[node.id]]),
    );
    if (Object.keys(dirty).length === 0) return;
    const sequence = ++latestSave.current;
    void saveLayout(dirty).then((result) => {
      if (result.ok) {
        synced.current = { ...synced.current, ...dirty };
        setKnown((current) => ({ ...dirty, ...current }));
      }
      // Only the newest save says whether the screen is saved.
      if (sequence === latestSave.current) setSaveFailed(!result.ok);
    });
  }, [graph.nodes, positions, phone]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const byId = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph.nodes]);
  const selected = selectedId ? (byId.get(selectedId) ?? null) : null;

  const needle = query.trim().toLowerCase();
  const results = needle ? graph.nodes.filter((node) => node.title.toLowerCase().includes(needle)).slice(0, MAX_RESULTS) : [];

  const pick = (id: string) => {
    setSelectedId(id);
    setQuery("");
  };
  const drop = (id: string, at: Point) => setKnown((current) => ({ ...current, [id]: at }));

  const pending = selected?.folder === null;
  const savedFrom = selected?.savedFrom === "claude" ? t("savedClaude") : t("savedWeb");

  return (
    <MapStage>
      <MapCanvas
        label={t("canvas")}
        nodes={graph.nodes}
        edges={graph.edges}
        positions={positions}
        selectedId={selectedId}
        groups
        rootName={t("root")}
        zoomIn={t("zoomIn")}
        zoomOut={t("zoomOut")}
        fit={t("fit")}
        onSelect={setSelectedId}
        onDrop={drop}
      />
      <MapTop brand={<Brand name={t("brand")} label={t("mark")} href={NEXUS_URL} />}>
        <MapSearch
          label={t("search")}
          hint={t("searchHint")}
          value={query}
          onChange={setQuery}
          inputRef={searchRef}
          results={results}
          nothing={needle && results.length === 0 ? t("searchNothing", { query: query.trim() }) : null}
          onPick={pick}
        />
      </MapTop>
      {(graph.leftOut > 0 || saveFailed) && (
        <MapBottom>
          {graph.leftOut > 0 && <Text>{t("leftOut", { shown: graph.nodes.length - graph.pending, count: graph.leftOut })}</Text>}
          {saveFailed && <Text error>{t("saveFailed")}</Text>}
        </MapBottom>
      )}
      {selected && (
        <MapCard label={t("card")}>
          <FolderChip folder={selected.folder ?? undefined} pending={pending}>
            {pending ? t("noNote") : selected.folder === "" ? t("root") : selected.folder}
          </FolderChip>
          <CardTitle pending={pending}>{selected.title}</CardTitle>
          <CardLead>{pending ? t("pendingLead") : selected.lead}</CardLead>
          <Figures>
            <Figure value={selected.outCount} label={t("outCount")} />
            <Figure value={selected.inCount} label={t("inCount")} />
          </Figures>
          <ChipRow>
            {selected.neighbours.map((id) => (
              <LinkChip key={id} pending={byId.get(id)?.folder === null} onClick={() => setSelectedId(id)}>{byId.get(id)?.title}</LinkChip>
            ))}
          </ChipRow>
          <Text>{selected.savedAt ? t("saved", { when: format.relativeTime(new Date(selected.savedAt)), from: savedFrom }) : t("pendingSaved")}</Text>
          {pending ? (
            <ButtonLink pending href={`/notas/nueva?titulo=${encodeURIComponent(selected.title)}`}>{t("create", { title: selected.title })}</ButtonLink>
          ) : (
            <ButtonLink solid href={`/notas/${selected.id}`}>{t("open")}</ButtonLink>
          )}
        </MapCard>
      )}
    </MapStage>
  );
}
