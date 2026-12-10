import Link from "next/link";
import type { ComponentProps, CSSProperties, ReactNode, Ref } from "react";
import { Dialog, DropdownMenu, IconButton } from "@radix-ui/themes";
import { Ellipsis } from "lucide-react";

import { folderColour } from "./theme";
import styles from "./note.module.css";

// A note's two columns: the note and its margin (from 1100), centred in the 1040 every reading screen shares.
export function NoteFrame({ margin, children }: { margin: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.frame}>
      <article className={styles.main}>{children}</article>
      <aside className={styles.margin}>{margin}</aside>
    </div>
  );
}

// The folder chip at the start, what a person does at the end.
export function Bar({ start, children }: { start?: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.bar}>
      {start}
      <div className={styles.barEnd}>{children}</div>
    </div>
  );
}

export function NoteTitle({ children }: { children: ReactNode }) {
  return <h1 className={styles.noteTitle}>{children}</h1>;
}

// «Sin guardar»: amber beside the save button while the text differs from the saved one.
export function Unsaved({ children }: { children: ReactNode }) {
  return <span className={styles.dirty} role="status">{children}</span>;
}

// A margin's section: «Vecinos», «Secretos».
export function MarginSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.marginCard}>
      <h2 className={styles.marginTitle}>{title}</h2>
      <div className={styles.rows}>{children}</div>
    </section>
  );
}

// A neighbour of the open note: → it links to it, ← it links here (with the line that holds the link), ↔ both.
export function NeighbourRow({ href, title, direction, directionLabel, line }: { href: string; title: string; direction: "out" | "in" | "both"; directionLabel: string; line?: string }) {
  const arrow = { out: "→", in: "←", both: "↔" }[direction];
  return (
    <Link href={href} className={styles.neighbour}>
      <span className={styles.neighbourArrow} role="img" aria-label={directionLabel}>{arrow}</span>
      <strong>{title}</strong>
      {line ? <span className={styles.neighbourLine}>{line}</span> : null}
    </Link>
  );
}

// A `#tag` in the text: a teal link to the notes that carry it.
export function TagLink({ href, children }: { href: string; children?: ReactNode }) {
  return <Link href={href} className={styles.tagLink}>{children}</Link>;
}

// The note's folder, its colour on the square before the path; a link to the notes in it, the root is the whole list.
export function NoteFolderChip({ folder, children }: { folder: string; children: ReactNode }) {
  const colour = folderColour(folder);
  return (
    <Link href={folder ? `/notas?folder=${encodeURIComponent(folder)}` : "/notas"} className={styles.folderLink} style={{ ["--chip" as string]: colour }}>
      <span className={styles.folderDot} aria-hidden="true" />
      {children}
    </Link>
  );
}

// Two or three choices of which one holds, drawn quietly: the chosen one lifts, none turns teal like a primary action.
// `hint` is the one line that says what the chosen one means.
export function Segmented<T extends string>({ label, value, options, onChange, hint }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; hint?: string }) {
  return (
    <div className={styles.segmentedField}>
      <div role="group" aria-label={label} className={styles.segmented}>
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={option.value === value} className={styles.segment} onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
      {hint ? <p className={styles.segmentHint}>{hint}</p> : null}
    </div>
  );
}

// A heading inside a note's screen, below its title.
export function SubTitle({ children }: { children: ReactNode }) {
  return <h2 className={styles.subTitle}>{children}</h2>;
}

// The editing field: mono, on the raised ground. `ref` lets the screen put the caret on a refused line.
export function MonoField({ label, ref, ...props }: Omit<ComponentProps<"textarea">, "className" | "style" | "ref"> & { label: string; ref?: Ref<HTMLTextAreaElement> }) {
  return <textarea ref={ref} aria-label={label} spellCheck={false} {...props} className={styles.mono} />;
}

// A panel over the field that asks for a decision (the conflict).
export function Panel({ children }: { children: ReactNode }) {
  return <section className={styles.panel} role="alert">{children}</section>;
}

// A notice above a note (RC-56): a sentence and the notes it names as links, a `warn` one in the amber of a decision pending,
// its answers as `children`.
// A link may say a word first (`before`): «enlaza a», «reemplazada por».
export function Notice({ text, links, warn, children }: { text: string; links?: { href: string; label: string; before?: string }[]; warn?: boolean; children?: ReactNode }) {
  return (
    <section className={warn ? styles.noticeWarn : styles.notice} role={warn ? "alert" : "note"}>
      <p className={styles.noticeText}>
        {text}
        {links?.map((link) => (
          <span key={link.href}>
            {link.before ? ` ${link.before}` : null}
            <Link href={link.href} className={styles.noticeLink}>{link.label}</Link>
          </span>
        ))}
      </p>
      {children}
    </section>
  );
}

// Two columns of the same width; `list` makes the first a narrow list beside the wide one (the history).
export function Compare({ list, children }: { list?: boolean; children: ReactNode }) {
  return <div className={list ? styles.compareList : styles.compare}>{children}</div>;
}

// One text under its caption, kept as written.
export function Version({ caption, children }: { caption: string; children: string }) {
  return (
    <div className={styles.version}>
      <strong>{caption}</strong>
      <pre className={styles.versionText}>{children}</pre>
    </div>
  );
}

// The rendered Markdown's column; the elements below are what react-markdown maps onto.
export function Prose({ inline, children }: { inline?: boolean; children: ReactNode }) {
  return <div className={inline ? styles.inline : styles.prose}>{children}</div>;
}

// The screen's title is the page's one `h1`: a first-level heading in the text is an `h2` drawn a size larger.
export function Heading({ level, children }: { level: 1 | 2 | 3 | 4 | 5 | 6; children?: ReactNode }) {
  if (level === 1) return <h2 className={styles.top}>{children}</h2>;
  const Tag = `h${level}` as const;
  return <Tag>{children}</Tag>;
}

export const Paragraph = ({ children }: { children?: ReactNode }) => <p>{children}</p>;
export const Bullets = ({ ordered, children }: { ordered?: boolean; children?: ReactNode }) => (ordered ? <ol>{children}</ol> : <ul>{children}</ul>);
// A task item loses its bullet: its box is the marker.
export const Item = ({ task, children }: { task?: boolean; children?: ReactNode }) => <li className={task ? styles.task : undefined}>{children}</li>;
export const Quote = ({ children }: { children?: ReactNode }) => <blockquote>{children}</blockquote>;
export const Rule = () => <hr />;
export const Code = ({ children }: { children?: ReactNode }) => <code>{children}</code>;
export const CodeBlock = ({ children }: { children?: ReactNode }) => <pre>{children}</pre>;
export const Cell = ({ header, children }: { header?: boolean; children?: ReactNode }) => (header ? <th>{children}</th> : <td>{children}</td>);

export function ScrollTable({ children }: { children?: ReactNode }) {
  return (
    <div className={styles.scroll}>
      <table>{children}</table>
    </div>
  );
}

// An address outside Nodex opens in a new tab and sends nothing along.
export function ExternalLink({ href, children }: { href: string; children?: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className={styles.external} aria-hidden="true">↗</span>
    </a>
  );
}

// RC-03, RC-59: the folder colours a link to a note; the amber dotted pending link offers to create it.
export function WikiLink({ href, folderColour, pending, children }: { href: string; folderColour?: string; pending?: boolean; children?: ReactNode }) {
  return (
    <Link href={href} className={pending ? styles.pending : styles.wiki} style={folderColour ? ({ "--wiki": folderColour } as CSSProperties) : undefined}>
      {children}
    </Link>
  );
}

export type MenuItem = { label: string; href?: string; onSelect?: () => void; danger?: boolean };

// `⋯`: a link item goes to its page, any other runs `onSelect`.
export function Menu({ label, items, small, disabled }: { label: string; items: MenuItem[]; small?: boolean; disabled?: boolean }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        <IconButton variant="soft" size={small ? "1" : undefined} disabled={disabled} aria-label={label}>
          <Ellipsis size={18} />
        </IconButton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end">
        {items.map((item) =>
          item.href ? (
            <DropdownMenu.Item key={item.label} asChild>
              <Link href={item.href}>{item.label}</Link>
            </DropdownMenu.Item>
          ) : (
            <DropdownMenu.Item key={item.label} color={item.danger ? "red" : undefined} onSelect={item.onSelect}>
              {item.label}
            </DropdownMenu.Item>
          ),
        )}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}

// A question over the screen: closes by its own button, Escape or the backdrop.
export function Modal({ open, onClose, title, description, children }: { open: boolean; onClose: () => void; title: string; description: string; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <Dialog.Content maxWidth="440px">
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Description size="2" color="gray" mb="4">
          {description}
        </Dialog.Description>
        {children}
      </Dialog.Content>
    </Dialog.Root>
  );
}
