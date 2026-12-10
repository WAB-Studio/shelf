import type { ReactNode } from "react";

import { BrandMark } from "./brand-mark";
import styles from "./due-card.module.css";

// The forest card that leads to the review: the parrot and its honey bubble, the count large over
// what it counts, and the way in as a honey button (the redesign's Registro board).
export function DueCard({
  count,
  label,
  bubble,
  action,
}: {
  count: number;
  label: string;
  bubble: [string, string];
  action: ReactNode;
}) {
  return (
    <section className={styles.card} aria-labelledby="wb-due">
      <div className={styles.parrot}>
        <BrandMark size="large" />
        <p className={styles.bubble}>
          {bubble[0]}
          <br />
          {bubble[1]}
        </p>
      </div>
      <h2 id="wb-due" className={styles.title}>
        <span className={styles.count}>{count}</span> {label}
      </h2>
      <div className={styles.action}>{action}</div>
    </section>
  );
}
