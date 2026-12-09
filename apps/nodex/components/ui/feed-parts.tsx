import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./feed.module.css";

// A titled stretch of a feed: «Por revisar», a day.
export function FeedSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

// One entry of a feed: the title links to its note, `meta` says what happened, the rest is `children`.
export function FeedCard({ href, title, chip, meta, children }: { href: string; title: string; chip?: ReactNode; meta: string; children?: ReactNode }) {
  return (
    <article className={styles.card}>
      <div className={styles.head}>
        <Link href={href} className={styles.cardTitle}>{title}</Link>
        {chip}
        <span className={styles.cardMeta}>{meta}</span>
      </div>
      {children}
    </article>
  );
}

// The lines a version added («+») and removed («−»), in mono.
export function DiffView({ label, lines }: { label: string; lines: { kind: "add" | "remove"; text: string }[] }) {
  return (
    <ul className={styles.diff} aria-label={label}>
      {lines.map((line, index) => (
        <li key={index} className={`${styles.diffLine} ${line.kind === "add" ? styles.added : styles.removed}`}>
          <span className={styles.sign}>{line.kind === "add" ? "+" : "−"}</span>
          <span>{line.text}</span>
        </li>
      ))}
    </ul>
  );
}

// The opening of a note Claude created, in place of a diff that would be all «+».
export function FeedExcerpt({ children }: { children: string }) {
  return <p className={styles.excerpt}>{children}</p>;
}
