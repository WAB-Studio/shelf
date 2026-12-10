import type { ReactNode } from "react";

import styles from "./quote.module.css";

// The reader's own phrase on a lavender panel, under a small captioned speech glyph (the review board's
// «Tu frase»). The phrase is English.
export function Quote({ caption, children }: { caption: string; children?: ReactNode }) {
  return (
    <figure className={styles.figure}>
      <figcaption className={styles.caption}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 5h16v11H9l-5 4z" />
        </svg>
        {caption}
      </figcaption>
      <blockquote lang="en" className={styles.phrase}>
        {children}
      </blockquote>
    </figure>
  );
}
