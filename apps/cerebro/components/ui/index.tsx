import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Button as RadixButton, TextField } from "@radix-ui/themes";

import styles from "./ui.module.css";

export { AppTheme } from "./app-theme";
export { folderColour, ROOT_COLOUR } from "./theme";

const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

// The signed-in frame: the floating `dock` over the screen, which leaves it room (DESIGN «Mapa»).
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

// The mark (a lit point) and the name.
export function Brand({ name, label }: { name: string; label: string }) {
  return (
    <div className={styles.brand}>
      <span className={styles.mark} role="img" aria-label={label} />
      {name}
    </div>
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
export { LocalMap, MapCanvas } from "./map-canvas";
export { CardLead, CardTitle, ChipRow, Figure, Figures, FolderChip, LegendChip, LinkChip, MapBottom, MapCard, MapSearch, MapStage, MapStats, MapTop, Toggle } from "./map-parts";

// A link that looks like a button: `solid` is the teal primary, otherwise the quiet one; `pending` is the amber of a missing note.
export function ButtonLink({ href, solid, pending, children }: { href: string; solid?: boolean; pending?: boolean; children: ReactNode }) {
  return (
    <RadixButton asChild variant={solid || pending ? "solid" : "soft"} color={pending ? "amber" : undefined}>
      <Link href={href}>{children}</Link>
    </RadixButton>
  );
}

export function Form(props: ComponentProps<"form">) {
  return <form {...props} className={styles.stack} />;
}

// An input with its label always visible above it.
export function Field({ label, ...props }: Omit<ComponentProps<typeof TextField.Root>, "className" | "style"> & { label: string }) {
  return (
    <label className={styles.stack}>
      <span className={styles.meta}>{label}</span>
      <TextField.Root size="3" {...props} />
    </label>
  );
}

// The floating dock on the desktop and the tablet, the bottom bar on the phone.
export function Dock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className={styles.dock}>
      {children}
    </nav>
  );
}

// An icon button, 44 square, teal when current. `desktopOnly` leaves it off the phone's bar.
export function DockLink({ href, label, icon, current, desktopOnly }: { href: string; label: string; icon: ReactNode; current?: boolean; desktopOnly?: boolean }) {
  return (
    <Link href={href} aria-label={label} title={label} aria-current={current ? "page" : undefined} className={join(styles.dockLink, desktopOnly && styles.notOnPhone)}>
      {icon}
    </Link>
  );
}
