import type { ReactNode } from "react";

import styles from "./lead-row.module.css";

// A screen's lead: its main card and, from 1024px, a 340px card beside it at the same height.
// An empty `aside` takes no room.
export function LeadRow({ aside, children }: { aside?: ReactNode; children?: ReactNode }) {
  return (
    <div className={styles.row}>
      <div className={styles.main}>{children}</div>
      {aside}
    </div>
  );
}
