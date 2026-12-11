import Link from "next/link";
import type { ComponentProps, CSSProperties, ReactNode } from "react";

import styles from "./ui.module.css";

const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

// Every screen: the shared 64 px header across the top, the screen under it in one column of 1100 at most.
export function Page({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.page}>
      {header}
      <main className={styles.content}>{children}</main>
    </div>
  );
}

// The columns of a desktop screen: `main` (the apps) with `middle` (the classes) under it in the wide column, `aside`
// (sites, projects, Claude) beside them. On the phone they stack in that order.
export function Columns({ main, middle, aside }: { main: ReactNode; middle?: ReactNode; aside: ReactNode }) {
  return (
    <div className={styles.columns}>
      <Stack gap={4}>
        {main}
        {middle}
      </Stack>
      <Stack gap={4}>{aside}</Stack>
    </div>
  );
}

// The figures a screen opens with, side by side: four on the desktop, two a row on the phone.
export function Stats({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className={styles.stats}>
      {children}
    </section>
  );
}

// One figure: what it is, the figure large, a line under it. The first figure of a row is the largest.
export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={styles.stat}>
      <span className={styles.meta}>{label}</span>
      <span className={styles.statValue} title={value}>{value}</span>
      {note === undefined ? null : <span className={styles.meta}>{note}</span>}
    </div>
  );
}

export type ClassRow = { key: string; tone: Tone; name: string; share: string; figure: string };

// Each class on its own line: its colour, its name, its share of the whole and its time, so no class is told by colour alone.
export function ClassRows({ rows }: { rows: ClassRow[] }) {
  return (
    <ul className={styles.classRows}>
      {rows.map((row) => (
        <li key={row.key} className={styles[`tone_${row.tone}`]}>
          <span className={styles.swatch} aria-hidden="true" />
          <Text truncate>{row.name}</Text>
          <span className={styles.meta}>{row.share}</span>
          <Text mono>{row.figure}</Text>
        </li>
      ))}
    </ul>
  );
}

// A form screen («Llaves», «Exportar») keeps a reading width inside the wide page.
export function Narrow({ children }: { children: ReactNode }) {
  return <div className={styles.narrow}>{children}</div>;
}

// A titled part of a screen: its title in the display face, its total at the right; `panel` makes it a raised panel.
export function Section({ title, figure, panel, children }: { title: ReactNode; figure?: ReactNode; panel?: boolean; children: ReactNode }) {
  return (
    <section className={join(styles.section, panel && styles.panel)}>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>{title}</h2>
        {figure === undefined ? null : <span className={styles.sectionFigure}>{figure}</span>}
      </div>
      {children}
    </section>
  );
}

type Step = { href: string; label: string };

function Chevron({ back }: { back?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d={back ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </svg>
  );
}

function PeriodStep({ step, back }: { step?: Step; back?: boolean }) {
  return step === undefined ? null : (
    <Link href={step.href} className={styles.periodStep} aria-label={step.label}>
      <Chevron back={back} />
    </Link>
  );
}

// The top line of a day or a week: ‹ › one period away, its name, then `children`: the way back to now beside the name,
// the small lines («Actualizado hace…», the devices) at the right. A period with no neighbour shows no arrow.
export function Period({ title, prev, next, children }: { title: string; prev?: Step; next?: Step; children?: ReactNode }) {
  return (
    <header className={styles.period}>
      <PeriodStep step={prev} back />
      <PeriodStep step={next} />
      <h1 className={styles.periodTitle}>{title}</h1>
      {children === undefined ? null : <div className={styles.periodMeta}>{children}</div>}
    </header>
  );
}

// Rows in one column; `lined` draws a line above each, the board's list.
export function Rows({ lined, children }: { lined?: boolean; children: ReactNode }) {
  return <div className={join(styles.rows, lined && styles.rowsLined)}>{children}</div>;
}

export function Stack({ gap = 2, children }: { gap?: 1 | 2 | 3 | 4; children: ReactNode }) {
  return <div className={join(styles.stack, styles[`gap${gap}`])}>{children}</div>;
}

// Two ends of one line: a name and its figure, a title and its steps.
export function Between({ children }: { children: ReactNode }) {
  return <div className={styles.between}>{children}</div>;
}

export type Tone = "code" | "ai" | "work" | "messages" | "games" | "social" | "shopping" | "study" | "system" | "other" | "claude" | "claudeWeb" | "claudeApp";

// A name and its figure over the bar under them. `inline` puts name, bar and figure on one line (the Apps panel).
// A long name truncates; the figure never wraps.
export function Meter({ name, figure, share, label, tone, wrap, inline }: { name: ReactNode; figure: ReactNode; share: number; label: string; tone?: Tone; wrap?: boolean; inline?: boolean }) {
  if (inline) {
    return (
      <div className={styles.meterInline}>
        <Text truncate>{name}</Text>
        <Bar share={share} label={label} tone={tone} />
        <Text mono>{figure}</Text>
      </div>
    );
  }
  return (
    <div className={join(styles.stack, styles.meter)}>
      <div className={styles.line}>
        <Text truncate={!wrap} wrap={wrap}>{name}</Text>
        <Text mono>{figure}</Text>
      </div>
      <Bar share={share} label={label} tone={tone} />
    </div>
  );
}

// A row that opens onto its detail: the native <details>, so it works without a script and by keyboard. The › sits at
// the row's start, centred on the row.
export function Disclosure({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className={styles.disclosure}>
      <summary className={styles.summary}>
        <span className={styles.chevron} aria-hidden="true">
          <Chevron />
        </span>
        <div className={styles.summaryRow}>{summary}</div>
      </summary>
      <div className={styles.disclosureBody}>{children}</div>
    </details>
  );
}

// Keeps a row with no detail in line with its neighbours that open: the width of a ›.
export function Gutter({ children }: { children: ReactNode }) {
  return <div className={styles.gutter}>{children}</div>;
}

export function Title({ children }: { children: ReactNode }) {
  return <h1 className={styles.title}>{children}</h1>;
}

// `more` is the accent line that opens what a list cut off («y N más»).
type TextVariant = "total" | "row" | "meta" | "more";

// `wrap` lets a long text take two lines before it is cut. `untitled` leaves the title to a parent that already has one.
export function Text({ variant = "row", mono, truncate, wrap, untitled, as = "span", children }: { variant?: TextVariant; mono?: boolean; truncate?: boolean; wrap?: boolean; untitled?: boolean; as?: "span" | "p"; children: ReactNode }) {
  const Tag = as;
  // A cut text carries its whole self as a hover and long-press title.
  const title = !untitled && (truncate || wrap) && typeof children === "string" ? children : undefined;
  return <Tag title={title} className={join(styles[variant], mono && styles.mono, !mono && styles.name, truncate && styles.truncate, wrap && styles.clamp)}>{children}</Tag>;
}

export type CompositionPart = { key: string; tone: Tone; seconds: number; name: string };

// A whole in parts: one slim stacked bar and a one-line legend under it. The parts are also written with their figures
// (ClassRows), never told by colour alone.
export function Composition({ parts, label }: { parts: CompositionPart[]; label: string }) {
  const total = Math.max(1, parts.reduce((sum, part) => sum + part.seconds, 0));
  return (
    <div className={styles.composition}>
      <div className={styles.stacked} role="img" aria-label={label}>
        {parts.map((part) => (
          <div key={part.key} className={join(styles.part, styles[`tone_${part.tone}`])} style={{ flexGrow: part.seconds / total }} />
        ))}
      </div>
      <ul className={styles.legend} aria-hidden="true">
        {parts.map((part) => (
          <li key={part.key} className={styles[`tone_${part.tone}`]}>
            <span className={styles.swatch} />
            {part.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

export type DayRow = { key: string; label: string; figure: string; share: number; future: boolean; description: string; href: string };

// The seven days of a week in one panel, each a link to its day: its figure, one bar against the week's longest day, its
// name. Seven standing columns on the desktop, rows on the phone. A day not reached is dashed and opens nothing.
export function DayRows({ days }: { days: DayRow[] }) {
  return (
    <ol className={join(styles.rows, styles.days)}>
      {days.map((day) => {
        const body = (
          <>
            <Text mono>{day.figure}</Text>
            <Bar standing share={day.share} label={day.description} />
            <span className={styles.dayName}>{day.label}</span>
          </>
        );
        return (
          <li key={day.key} className={day.future ? styles.dayFuture : undefined}>
            {day.future ? <div className={styles.day}>{body}</div> : <Link href={day.href} className={join(styles.day, styles.rowLink)}>{body}</Link>}
          </li>
        );
      })}
    </ol>
  );
}

// The shared header: the rooster and the name on the left, the sections beside them, the tools at the far right.
export function Header({ brand, href, children }: { brand: ReactNode; href: string; children?: ReactNode }) {
  return (
    <header className={styles.header}>
      <Link href={href} className={styles.brand}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a 28 px static SVG needs no optimiser */}
        <img src="/timelog.svg" alt="" width={28} height={28} className={styles.logo} />
        {brand}
      </Link>
      <div className={styles.headerEnd}>{children}</div>
    </header>
  );
}

// The header's far right: the theme and the language side by side.
export function HeaderTools({ children }: { children: ReactNode }) {
  return <div className={styles.headerTools}>{children}</div>;
}

// One bar, its length a share of the longest (DESIGN: the only graphic). `standing` stands it up on the desktop.
export function Bar({ share, label, tone, standing }: { share: number; label: string; tone?: Tone; standing?: boolean }) {
  const clamped = Math.max(0, Math.min(1, share));
  return (
    <div className={join(styles.track, tone && styles[`tone_${tone}`], standing && styles.standing)} role="img" aria-label={label}>
      <div className={styles.fill} style={{ "--share": clamped } as CSSProperties} />
    </div>
  );
}

export function TextLink({ current, pill, button, ...props }: ComponentProps<typeof Link> & { current?: boolean; pill?: boolean; button?: boolean }) {
  return <Link {...props} aria-current={current ? "page" : undefined} className={join(styles.link, current && styles.current, pill && styles.pill, button && styles.pillPrimary)} />;
}

export function Nav({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className={styles.nav}>
      {children}
    </nav>
  );
}

// `danger` is the solid red of a confirmed destructive press; `quietDanger` is red text alone, the way in; `icon` a
// square button that holds a glyph alone (it needs an aria-label).
export function Button({ quiet, danger, quietDanger, icon, ...props }: ComponentProps<"button"> & { quiet?: boolean; danger?: boolean; quietDanger?: boolean; icon?: boolean }) {
  return <button {...props} className={join(styles.button, quiet && styles.quiet, danger && styles.danger, quietDanger && styles.quietDanger, icon && styles.iconButton)} />;
}

export function Input(props: ComponentProps<"input">) {
  return <input {...props} className={styles.input} />;
}

// An input with its label always visible above it.
export function Field({ label, ...props }: ComponentProps<"input"> & { label: string }) {
  return (
    <label className={styles.field}>
      <Text variant="meta">{label}</Text>
      <Input {...props} />
    </label>
  );
}

// Answers a press in place: «¿Revocar?» and its two ends.
export function Confirm({ children }: { children: ReactNode }) {
  return <div className={styles.confirm}>{children}</div>;
}

export function Form(props: ComponentProps<"form">) {
  return <form {...props} className={styles.form} />;
}

// `row` puts the text and its copy button on one line.
export function CodeBlock({ row, children }: { row?: boolean; children: ReactNode }) {
  return <div className={row ? styles.codeRow : styles.codeBlock}>{children}</div>;
}

export function Code({ children }: { children: ReactNode }) {
  return <pre className={styles.code}>{children}</pre>;
}
export { NarrowSkeleton, PeriodSkeleton } from "./skeletons";
