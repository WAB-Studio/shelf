import type { ReactNode } from "react";
import { Search } from "lucide-react";

import { folderColour } from "./theme";
import styles from "./map.module.css";

// The map screen's frame and floating parts (docs/cerebro/DESIGN.md «Mapa», «Teléfono»); the canvas sits behind them.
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
  hint: string;
  value: string;
  onChange: (value: string) => void;
  inputRef: React.Ref<HTMLInputElement>;
  results: { id: string; title: string }[];
  nothing: string | null;
  onPick: (id: string) => void;
};

// A search bar whose matches are buttons below it; `hint` is the shortcut.
export function MapSearch({ label, hint, value, onChange, inputRef, results, nothing, onPick }: SearchProps) {
  return (
    <div className={styles.search}>
      <label className={styles.searchBar}>
        <Search size={16} aria-hidden="true" />
        <input ref={inputRef} type="search" className={styles.searchInput} aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />
        <kbd className={styles.hint}>{hint}</kbd>
      </label>
      {(results.length > 0 || nothing) && (
        <ul className={styles.results}>
          {results.map((result) => (
            <li key={result.id}>
              <button type="button" className={styles.result} onClick={() => onPick(result.id)}>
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

// The chosen note: a panel on the right from 700, a sheet over the bottom bar under it.
export function MapCard({ label, children }: { label: string; children: ReactNode }) {
  return (
    <aside aria-label={label} className={styles.card}>
      <span className={styles.grip} aria-hidden="true" />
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

export function Figures({ children }: { children: ReactNode }) {
  return <div className={styles.figures}>{children}</div>;
}

export function Figure({ value, label }: { value: number; label: string }) {
  return (
    <div className={styles.figure}>
      <div className={styles.figureValue}>{value}</div>
      <div className={styles.figureLabel}>{label}</div>
    </div>
  );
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
export function Toggle({ pressed, short, onClick, children }: { pressed: boolean; short?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={styles.toggle} aria-pressed={pressed} onClick={onClick}>
      {short && <span className={styles.onPhone}>{short}</span>}
      <span className={short ? styles.notOnPhone : undefined}>{children}</span>
    </button>
  );
}

// A folder of the legend: its colour and how many notes it holds.
export function LegendChip({ folder, count, children }: { folder: string; count: number; children: ReactNode }) {
  const colour = folderColour(folder);
  return (
    <span className={styles.legend}>
      <span className={styles.legendDot} style={{ background: colour, boxShadow: `0 0 8px ${colour}` }} />
      {children}
      <span className={styles.legendCount}>{count}</span>
    </span>
  );
}

export function MapStats({ children }: { children: ReactNode }) {
  return <span className={styles.stats}>{children}</span>;
}
