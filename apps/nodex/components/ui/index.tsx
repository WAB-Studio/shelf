import Link from "next/link";
import { useId, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { Button as RadixButton, TextField } from "@radix-ui/themes";
import { Search } from "lucide-react";

import styles from "./ui.module.css";

export { AppTheme } from "./app-theme";
export { folderColour, ROOT_COLOUR } from "./theme";

const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

// The signed-in frame: the `dock` (the 64 px header on a wide screen, the bottom bar on the phone) and the screen under it.
export function Shell({ dock, children }: { dock: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.shell}>
      {dock}
      <main className={styles.content}>{children}</main>
    </div>
  );
}

// A screen with no dock, its card in the middle: sign in, a missing page.
export function Centered({ children }: { children: ReactNode }) {
  return (
    <main className={styles.center}>
      <div className={styles.card}>{children}</div>
    </main>
  );
}

export function Stack({ children }: { children: ReactNode }) {
  return <div className={styles.stack}>{children}</div>;
}

export function Row({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}

// The mark: the icon's constellation without its square, so it sits on any panel.
export function Mark({ label, size = 28 }: { label: string; size?: number }) {
  return (
    <svg className={styles.mark} width={size} height={size} viewBox="96 110 330 330" role="img" aria-label={label}>
      <g stroke="#56707A" strokeWidth="16" strokeLinecap="round">
        <line x1="256" y1="270" x2="150" y2="160" />
        <line x1="256" y1="270" x2="372" y2="178" />
        <line x1="150" y1="160" x2="372" y2="178" />
      </g>
      <line x1="256" y1="270" x2="190" y2="384" stroke="#A9C0C6" strokeWidth="16" strokeLinecap="round" />
      <circle cx="150" cy="160" r="38" fill="#8FBFA9" />
      <circle cx="372" cy="178" r="34" fill="#D9B98A" />
      <circle cx="190" cy="384" r="32" fill="#B6A9D6" />
      <circle cx="256" cy="270" r="62" fill="#A9C0C6" />
    </svg>
  );
}

// The mark and the name; with `href` they are a link out of the app.
export function Brand({ name, label, href }: { name: string; label: string; href?: string }) {
  const content = (
    <>
      <Mark label={label} />
      {name}
    </>
  );
  return href ? <a href={href} className={styles.brand}>{content}</a> : <div className={styles.brand}>{content}</div>;
}

// A reading screen's column: Hoy, Notas, Claude.
export function Page({ children }: { children: ReactNode }) {
  return <div className={styles.page}>{children}</div>;
}

// The screen's title with a line under it, its actions at the right. `primary` is the one the screen is for: last at the
// right on a wide screen, first on the phone.
export function PageHeader({ title, meta, actions, primary }: { title: string; meta?: string; actions?: ReactNode; primary?: ReactNode }) {
  return (
    <header className={styles.pageHeader}>
      <div>
        <h1 className={styles.pageTitle}>{title}</h1>
        {meta ? <p className={styles.meta}>{meta}</p> : null}
      </div>
      {actions || primary ? (
        <div className={styles.row}>
          {actions}
          {primary ? <div className={styles.primary}>{primary}</div> : null}
        </div>
      ) : null}
    </header>
  );
}

// A small caps heading over a stretch of a screen: «Últimas lecturas de secretos».
export function SectionLabel({ children }: { children: ReactNode }) {
  return <h2 className={styles.sectionLabel}>{children}</h2>;
}

// A link inside a sentence.
export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className={styles.inlineLink}>{children}</Link>;
}

// A GET search: one field with its glass; Enter sends it. `keep` are the filters that travel along.
export function SearchBar({ action, label, defaultValue, keep }: { action: string; label: string; defaultValue: string; keep: Record<string, string> }) {
  return (
    <form action={action} method="get" role="search" className={styles.search}>
      <Search size={18} aria-hidden="true" className={styles.searchIcon} />
      <input type="search" name="q" aria-label={label} placeholder={label} defaultValue={defaultValue} className={styles.searchInput} />
      <Hidden values={keep} />
    </form>
  );
}

// The diary's lines: the hour in its own column, the words beside it.
export function Timeline({ children }: { children: ReactNode }) {
  return <ol className={styles.timeline}>{children}</ol>;
}

export function Entry({ time, children }: { time: string; children: ReactNode }) {
  return (
    <li className={styles.entry}>
      <time className={styles.entryTime}>{time}</time>
      <div className={styles.entryText}>{children}</div>
    </li>
  );
}

// The field a line is written in, its label as the placeholder.
export function Composer({ label, ...props }: Omit<ComponentProps<"input">, "className" | "style" | "placeholder"> & { label: string }) {
  return (
    <label className={styles.composer}>
      <input aria-label={label} placeholder={label} {...props} className={styles.composerInput} />
    </label>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <h1 className={styles.title}>{children}</h1>;
}

// `error` is the amber of a refusal that stays beside what caused it.
export function Text({ error, children }: { error?: boolean; children: ReactNode }) {
  return <p className={error ? styles.error : styles.meta} role={error ? "alert" : undefined}>{children}</p>;
}

// What a screen says when it has nothing: the dim point, the sentence, then its actions.
export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <section className={styles.empty}>
      <span className={styles.emptyPoint} aria-hidden="true" />
      {children}
    </section>
  );
}

export { Button } from "@radix-ui/themes";
export { Bar, Bullets, Cell, Code, CodeBlock, Compare, ExternalLink, Heading, Item, MarginSection, Menu, Modal, MonoField, NeighbourRow, NoteFolderChip, NoteFrame, NoteTitle, Notice, Panel, Paragraph, Prose, Quote, Rule, ScrollTable, Segmented, SubTitle, TagLink, Unsaved, Version, WikiLink, type MenuItem } from "./note-parts";
export { CopyButton } from "./copy-button";
export { DiffView, FeedCard, FeedExcerpt, FeedSection } from "./feed-parts";
export { MapCanvas } from "./map-canvas";
export { CardLead, CardTitle, ChipRow, FolderChip, LinkChip, MapBottom, MapCard, MapSearch, MapStage, MapTop } from "./map-parts";

// A link that looks like a button: `solid` is the teal primary, otherwise the soft one; `quiet` is bare text, for a way
// to go back or forward; `pending` is the amber of a missing note. `download` is a plain anchor, so the router never
// prefetches a file.
export function ButtonLink({ href, solid, quiet, pending, download, children }: { href: string; solid?: boolean; quiet?: boolean; pending?: boolean; download?: boolean; children: ReactNode }) {
  return (
    <RadixButton asChild variant={solid || pending ? "solid" : quiet ? "ghost" : "soft"} color={pending ? "amber" : undefined}>
      {download ? <a href={href} download>{children}</a> : <Link href={href}>{children}</Link>}
    </RadixButton>
  );
}

// `docked` rides the bottom of the viewport while its screen is longer than it.
export function Form({ docked, ...props }: Omit<ComponentProps<"form">, "className" | "style"> & { docked?: boolean }) {
  return <form {...props} className={join(styles.form, docked && styles.docked)} />;
}

// The values a GET form carries along unseen; an empty one is left out of the address.
export function Hidden({ values }: { values: Record<string, string> }) {
  return Object.entries(values).map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null));
}

// An input with its label always visible above it.
export function Field({ label, ...props }: Omit<ComponentProps<typeof TextField.Root>, "className" | "style"> & { label: string }) {
  return (
    <label className={styles.field}>
      <span className={styles.meta}>{label}</span>
      <TextField.Root size="3" {...props} />
    </label>
  );
}

// The folder a note lives in: the folders that exist are offered as the person types, and a name that is none says it is new.
export function FolderField({ label, folders, isNew, newHint, ...props }: Omit<ComponentProps<typeof TextField.Root>, "className" | "style" | "list"> & { label: string; folders: string[]; isNew: boolean; newHint: string }) {
  const list = useId();
  return (
    <div className={styles.field}>
      <Field label={label} list={list} autoComplete="off" {...props} />
      <datalist id={list}>
        {folders.map((folder) => (
          <option key={folder} value={folder} />
        ))}
      </datalist>
      {isNew ? <p className={styles.fieldHint}>{newHint}</p> : null}
    </div>
  );
}

// A filter as a link: the URL holds it. `colour` is a folder's own; `active` rings it in teal.
export function Chip({ href, active, colour, children }: { href: string; active?: boolean; colour?: string; children: ReactNode }) {
  return (
    <Link href={href} aria-current={active ? "true" : undefined} className={styles.chip} style={colour ? ({ "--chip": colour } as CSSProperties) : undefined}>
      {colour ? <span className={styles.chipDot} aria-hidden="true" /> : null}
      {children}
    </Link>
  );
}

// A row of chips under its visible label; `end` pushes it to the right of the row it shares.
export function Chips({ label, end, children }: { label: string; end?: boolean; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className={join(styles.chips, end && styles.chipsEnd)}>
      <span className={styles.chipsLabel} aria-hidden="true">{label}</span>
      {children}
    </div>
  );
}

// A folder's island label over its notes, in the folder's colour, and none when the screen already names the folder.
// `grid` lays the notes as cards across the width. With `href` the label is a link.
export function NoteGroup({ label, colour, grid, href, children }: { label?: string; colour: string; grid?: boolean; href?: string; children: ReactNode }) {
  return (
    <section className={styles.group} style={{ "--group": colour } as CSSProperties}>
      {label ? <h2 className={styles.groupLabel}>{href ? <Link href={href} className={styles.groupLink}>{label}</Link> : label}</h2> : null}
      <div className={grid ? styles.cards : styles.stackTight}>{children}</div>
    </section>
  );
}

// One note of a list: the title links to it, then what is said about it and a snippet, the words a search hit is in set bold.
// `current` rings the note that is open.
export function NoteRow({ href, title, meta, snippet, current }: { href?: string; title: string; meta: string; snippet?: { text: string; match?: boolean }[]; current?: boolean }) {
  return (
    <article className={join(styles.noteRow, current && styles.noteRowCurrent)} aria-current={current ? "page" : undefined}>
      {href ? <Link href={href} className={styles.noteTitle}>{title}</Link> : <span className={styles.noteTitle}>{title}</span>}
      <p className={styles.meta}>{meta}</p>
      {snippet && snippet.length > 0 ? (
        <p className={styles.snippet}>
          {snippet.map((part, index) => (part.match ? <mark key={index} className={styles.match}>{part.text}</mark> : part.text))}
        </p>
      ) : null}
    </article>
  );
}

// Lines of text, each its own paragraph.
export function Lines({ lines }: { lines: string[] }) {
  return (
    <div className={styles.lines}>
      {lines.map((line, index) => (
        <p key={index} className={styles.line}>{line}</p>
      ))}
    </div>
  );
}

// The 64 px header on the desktop and the tablet (the `brand` at its left, the sections beside it), the bottom bar on the phone.
export function Dock({ label, brand, children }: { label: string; brand: ReactNode; children: ReactNode }) {
  return (
    <header className={styles.dock}>
      {brand}
      <nav aria-label={label} className={styles.dockNav}>
        {children}
      </nav>
    </header>
  );
}

// The mark and the app's name at the header's left, a link out to Nexus; not on the phone's bar.
export function DockBrand({ href, name, label }: { href: string; name: string; label: string }) {
  return (
    <a href={href} title={label} className={styles.dockBrand}>
      <Mark label={label} size={28} />
      <span>{name}</span>
    </a>
  );
}

// A section of the header: its name in a pill, filled when current; on the phone an icon over its 11px label.
export function DockLink({ href, label, icon, current }: { href: string; label: string; icon: ReactNode; current?: boolean }) {
  return (
    <Link href={href} aria-current={current ? "page" : undefined} className={styles.dockLink}>
      <span className={styles.dockIcon} aria-hidden="true">{icon}</span>
      <span className={styles.dockLabel}>{label}</span>
    </Link>
  );
}

// A collapsed section: only its summary shows until the person opens it.
export function Details({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className={styles.details}>
      <summary className={styles.summary}>{summary}</summary>
      <div className={styles.stack}>{children}</div>
    </details>
  );
}

// A command or an address to copy, in the monospace face; it wraps instead of scrolling.
export function Command({ children }: { children: ReactNode }) {
  return <code className={styles.code}>{children}</code>;
}

// A titled line with what is said about it and its action beside it: a key, a connection, a trashed note. `href` makes
// the title a link.
export function ListRow({ title, meta, action, href }: { title: string; meta: string; action: ReactNode; href?: string }) {
  return (
    <article className={styles.listRow}>
      <div className={styles.grow}>
        {href ? <Link href={href} className={styles.noteTitle}>{title}</Link> : <span className={styles.noteTitle}>{title}</span>}
        <p className={styles.meta}>{meta}</p>
      </div>
      {action}
    </article>
  );
}

// A secret in a note's margin: its label and `badge` over a dashed box with the value (masked until `revealed`, then
// mono and selected whole by a click) and its `actions`; `menu` sits at the head's right.
export function SecretRow({ label, badge, badgeTitle, revealed, value, menu, actions }: { label: string; badge?: string; badgeTitle?: string; revealed: boolean; value: string; menu: ReactNode; actions: ReactNode }) {
  return (
    <article className={styles.secret}>
      <div className={styles.secretHead}>
        <div className={styles.grow}>
          {label} {badge ? <span className={styles.badge} title={badgeTitle}>{badge}</span> : null}
        </div>
        {menu}
      </div>
      <div className={styles.secretValue}>
        <span className={revealed ? styles.revealed : styles.secretMask}>{value}</span>
        {actions}
      </div>
    </article>
  );
}

// A log's lines, one dense line each between hairlines.
export function LogList({ children }: { children: ReactNode }) {
  return <ul className={styles.log}>{children}</ul>;
}

// One line of a log: what happened (a link when it has a place to go), then the detail beside it. `blocked` is the
// amber of a refusal.
export function LogLine({ href, title, meta, blocked }: { href?: string; title: string; meta: string; blocked?: boolean }) {
  return (
    <li className={join(styles.logLine, blocked && styles.blocked)}>
      {href ? <Link href={href} className={styles.logTitle}>{title}</Link> : <span className={styles.logTitle}>{title}</span>}
      <span className={styles.logMeta}>{meta}</span>
    </li>
  );
}
