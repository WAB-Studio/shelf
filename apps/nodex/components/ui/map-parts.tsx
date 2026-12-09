"use client";

import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { Search } from "lucide-react";

import { folderColour } from "./theme";
import styles from "./map.module.css";

// The map screen's frame and floating parts (docs/nodex/DESIGN.md «Mapa», «Teléfono»); the canvas sits behind them.
export function MapStage({ children }: { children: ReactNode }) {
  return <div className={styles.stage}>{children}</div>;
}

export function MapTop({ brand, children }: { brand: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.top}>
      <div className={styles.brandSlot}>{brand}</div>
      {children}
    </div>
  );
}

type SearchProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  inputRef: React.Ref<HTMLInputElement>;
  results: { id: string; title: string }[];
  nothing: string | null;
  onPick: (id: string) => void;
};

// A search bar whose matches sit below it: Enter picks the highlighted one (the first to begin with), ↑ and ↓ move it.
export function MapSearch({ label, value, onChange, inputRef, results, nothing, onPick }: SearchProps) {
  const [highlighted, setHighlighted] = useState(0);
  const active = Math.min(highlighted, results.length - 1);
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setHighlighted((active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      onPick(results[active].id);
    }
  };
  return (
    <div className={styles.search}>
      <label className={styles.searchBar}>
        <Search size={16} aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls="map-results"
          aria-activedescendant={results.length > 0 ? `map-result-${active}` : undefined}
          className={styles.searchInput}
          aria-label={label}
          placeholder={label}
          value={value}
          onChange={(event) => {
            setHighlighted(0);
            onChange(event.target.value);
          }}
          onKeyDown={onKeyDown}
        />
      </label>
      {(results.length > 0 || nothing) && (
        <ul id="map-results" role="listbox" aria-label={label} className={styles.results}>
          {results.map((result, index) => (
            <li key={result.id} role="presentation">
              <button type="button" id={`map-result-${index}`} role="option" aria-selected={index === active} tabIndex={-1} className={styles.result} onClick={() => onPick(result.id)}>
                {result.title}
              </button>
            </li>
          ))}
          {nothing && <li className={styles.nothing}>{nothing}</li>}
        </ul>
      )}
    </div>
  );
}

// The chosen note: a panel on the right from 700, a sheet over the bottom bar under it. On the sheet the grip closes it,
// by a tap or by dragging it down.
export function MapCard({ label, closeLabel, onClose, children }: { label: string; closeLabel: string; onClose: () => void; children: ReactNode }) {
  const from = useRef<number | null>(null);
  return (
    <aside aria-label={label} className={styles.card} data-map-cover="">
      <button
        type="button"
        className={styles.grip}
        aria-label={closeLabel}
        onPointerDown={(event) => {
          from.current = event.clientY;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={(event) => {
          if (from.current !== null && event.clientY - from.current > -6) onClose();
          from.current = null;
        }}
        onPointerCancel={() => (from.current = null)}
        onClick={(event) => event.detail === 0 && onClose()}
      />
      {children}
    </aside>
  );
}

// The folder in its colour; `pending` is the amber of a link no note answers.
export function FolderChip({ folder, pending, children }: { folder?: string; pending?: boolean; children: ReactNode }) {
  const colour = pending ? "#FCD34D" : folderColour(folder ?? "");
  return (
    <span className={styles.folderChip} data-pending={pending || undefined} style={{ color: colour, ["--chip" as string]: colour }}>
      <span className={styles.chipDot} />
      {children}
    </span>
  );
}

export function CardTitle({ pending, children }: { pending?: boolean; children: ReactNode }) {
  return <h2 className={pending ? styles.cardTitlePending : styles.cardTitle}>{children}</h2>;
}

export function CardLead({ children }: { children: ReactNode }) {
  return <p className={styles.lead}>{children}</p>;
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <div className={styles.chips}>{children}</div>;
}

// A linked note as a button that selects it.
export function LinkChip({ pending, onClick, children }: { pending?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={pending ? styles.linkChipPending : styles.linkChip} onClick={onClick}>
      {children}
    </button>
  );
}

export function MapBottom({ children }: { children: ReactNode }) {
  return <div className={styles.bottom}>{children}</div>;
}

// `short` is the phone's wording, where the bar is narrow.
