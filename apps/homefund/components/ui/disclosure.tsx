import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

import styles from "./disclosure.module.css";

/**
 * A folded part of a screen: the summary line stays, what it opens stays out of
 * the way until asked for. A native `<details>`, so the keyboard and the
 * accessibility tree get it for free.
 */
export function Disclosure({ summary, children }: { summary: string; children?: ReactNode }) {
  return (
    <details className={styles.root}>
      <summary className={styles.summary}>
        {summary}
        <ChevronDown size={16} aria-hidden className={styles.chevron} />
      </summary>
      <div className={styles.body}>{children}</div>
    </details>
  );
}
