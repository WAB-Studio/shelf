import type { ReactNode } from "react";

import styles from "./review-layout.module.css";

// The review board: the session, and an aside beside it from 1024px.
export function ReviewLayout({ children, side }: { children: ReactNode; side: ReactNode }) {
  return (
    <div className={styles.layout}>
      <div className={styles.main}>{children}</div>
      <aside className={styles.side}>{side}</aside>
    </div>
  );
}
