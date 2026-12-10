import type { ReactNode } from "react";
import { Card } from "@radix-ui/themes";
import { ChevronDown } from "lucide-react";

import styles from "./fold-row.module.css";

/**
 * A part of a screen folded into one card row until asked for: a native `<details>`
 * whose summary spans the row. `bordered` draws its own card; `card` sits in a Radix
 * Card, and `line` names it for whoever reads `data-line`.
 */
export function FoldRow({
  summary,
  variant,
  line,
  children,
}: {
  summary: ReactNode;
  variant: "bordered" | "card";
  line?: string;
  children: ReactNode;
}) {
  const fold = (
    <details className={`${styles.root} ${variant === "card" ? styles.inCard : styles.bordered}`}>
      <summary className={styles.summary}>
        {summary}
        <ChevronDown size={16} aria-hidden className={styles.chevron} />
      </summary>
      <div className={styles.body}>{children}</div>
    </details>
  );
  if (variant === "bordered") return fold;
  return (
    <Card size="2" data-line={line} className={styles.card}>
      {fold}
    </Card>
  );
}
