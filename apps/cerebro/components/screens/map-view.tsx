"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";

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
  LegendChip,
  LinkChip,
  MapBottom,
  MapCanvas,
  MapCard,
  MapSearch,
  MapStage,
  MapStats,
  MapTop,
  Text,
  Toggle,
} from "@/components/ui";
import { folderCounts, relativeTime, type Graph } from "@/lib/map/graph";
import { layout, type Point, type Positions } from "@/lib/map/layout";

const MAX_RESULTS = 6;

// «Mapa» (RC-32 to RC-34): the canvas, and the search, the card and the toggles around it as DOM, so a keyboard reaches them.
export function MapView({ graph, saved }: { graph: Graph; saved: Positions }) {
  const t = useTranslations("map");
  const [positions, setPositions] = useState(() => layout({ nodes: graph.nodes, edges: graph.edges, saved }));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [groups, setGroups] = useState(true);
  const [onlyNeighbours, setOnlyNeighbours] = useState(false);
  const [query, setQuery] = useState("");
  const [saveFailed, setSaveFailed] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const persist = async (places: Positions) => {
    const result = await saveLayout(places);
    setSaveFailed(!result.ok);
  };

  // A note the layout has just placed is kept from now on.
  useEffect(() => {
    const fresh = Object.fromEntries(graph.nodes.filter((node) => node.folder !== null && !saved[node.id]).map((node) => [node.id, positions[node.id]]));
    if (Object.keys(fresh).length > 0) void saveLayout(fresh).then((result) => setSaveFailed(!result.ok));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const shown = useMemo(() => {
    if (!onlyNeighbours || !selected) return graph;
    const keep = new Set([selected.id, ...selected.neighbours]);
    return { ...graph, nodes: graph.nodes.filter((node) => keep.has(node.id)), edges: graph.edges.filter((edge) => keep.has(edge.from) && keep.has(edge.to)) };
  }, [graph, onlyNeighbours, selected]);

  const needle = query.trim().toLowerCase();
  const results = needle ? graph.nodes.filter((node) => node.title.toLowerCase().includes(needle)).slice(0, MAX_RESULTS) : [];

  const pick = (id: string) => {
    setSelectedId(id);
    setQuery("");
  };
  const drop = (id: string, at: Point) => {
    setPositions((current) => ({ ...current, [id]: at }));
    if (byId.get(id)?.folder !== null) void persist({ [id]: at });
  };

  const pending = selected?.folder === null;
  const savedFrom = selected?.savedFrom === "claude" ? t("savedClaude") : t("savedWeb");

  return (
    <MapStage>
      <MapCanvas
        label={t("canvas")}
        nodes={shown.nodes}
        edges={shown.edges}
        positions={positions}
        selectedId={selectedId}
        groups={groups}
        rootName={t("root")}
        zoomIn={t("zoomIn")}
        zoomOut={t("zoomOut")}
        fit={t("fit")}
        onSelect={setSelectedId}
        onDrop={drop}
      />
      <MapTop brand={<Brand name={t("brand")} label={t("mark")} />}>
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
      <MapBottom>
        <Toggle pressed={groups} onClick={() => setGroups(!groups)}>{t("groups")}</Toggle>
        <Toggle pressed={onlyNeighbours} onClick={() => setOnlyNeighbours(!onlyNeighbours)}>{t("neighboursOnly")}</Toggle>
        {folderCounts(graph.nodes).map(({ folder, count }) => (
          <LegendChip key={folder} folder={folder} count={count}>{folder === "" ? t("root") : folder}</LegendChip>
        ))}
        <MapStats>{t("stats", { notes: graph.nodes.length - graph.pending, links: graph.edges.length, pending: graph.pending })}</MapStats>
      </MapBottom>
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
          <Text>{selected.savedAt ? t("saved", { when: relativeTime(selected.savedAt), from: savedFrom }) : t("pendingSaved")}</Text>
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
