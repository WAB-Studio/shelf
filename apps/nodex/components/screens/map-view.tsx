"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";

import { saveLayout } from "@/app/actions/save-layout";
import {
  ButtonLink,
  CardLead,
  CardTitle,
  ChipRow,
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
import { agoUnit } from "@/lib/notes/ago";
import type { Point, Positions } from "@/lib/map/positions";

const MAX_RESULTS = 6;

// «Mapa» (RC-104, RC-91, RC-101, RC-103): the canvas, and the search, the card around it as DOM, so a keyboard reaches them.
export function MapView({ graph, saved }: { graph: Graph; saved: Positions }) {
  const t = useTranslations("map");
  const format = useFormatter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [now] = useState(() => new Date());
  const [saveFailed, setSaveFailed] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const latestSave = useRef(0);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === "Escape") {
        // The first Escape clears the search, the next closes the card.
        if (query !== "") setQuery("");
        else setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [query]);

  const byId = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph.nodes]);
  const selected = selectedId ? (byId.get(selectedId) ?? null) : null;

  const needle = query.trim().toLowerCase();
  const results = needle ? graph.nodes.filter((node) => node.title.toLowerCase().includes(needle)).slice(0, MAX_RESULTS) : [];

  const pick = (id: string) => {
    setSelectedId(id);
    setQuery("");
  };
  // Keeps a dragged note where it was left (RC-103); only the newest save says whether the screen is saved.
  const drop = (id: string, at: Point) => {
    const sequence = ++latestSave.current;
    void saveLayout({ [id]: at }).then((result) => sequence === latestSave.current && setSaveFailed(!result.ok));
  };

  const savedFrom = selected?.savedFrom === "claude" ? t("savedClaude") : t("savedWeb");

  return (
    <MapStage>
      <MapCanvas
        label={t("canvas")}
        nodes={graph.nodes}
        edges={graph.edges}
        saved={saved}
        selectedId={selectedId}
        rootName={t("root")}
        zoomIn={t("zoomIn")}
        zoomOut={t("zoomOut")}
        fit={t("fit")}
        onSelect={setSelectedId}
        onDrop={drop}
      />
      <MapTop>
        <MapSearch
          label={t("search")}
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
          {graph.leftOut > 0 && <Text>{t("leftOut", { shown: graph.nodes.length, count: graph.leftOut })}</Text>}
          {saveFailed && <Text error>{t("saveFailed")}</Text>}
        </MapBottom>
      )}
      {selected && (
        <MapCard label={t("card")} closeLabel={t("close")} onClose={() => setSelectedId(null)}>
          <FolderChip folder={selected.folder}>{selected.folder === "" ? t("root") : selected.folder}</FolderChip>
          <CardTitle>{selected.title}</CardTitle>
          <CardLead>{selected.lead}</CardLead>
          <ChipRow>
            {selected.neighbours.map((id) => (
              <LinkChip key={id} onClick={() => setSelectedId(id)}>{byId.get(id)?.title}</LinkChip>
            ))}
          </ChipRow>
          <Text>{t("saved", { when: format.relativeTime(new Date(selected.savedAt), { now, unit: agoUnit(new Date(selected.savedAt), now) }), from: savedFrom })}</Text>
          <ButtonLink solid href={`/notas/${selected.id}`}>{t("open")}</ButtonLink>
        </MapCard>
      )}
    </MapStage>
  );
}
