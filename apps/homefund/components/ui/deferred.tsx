import type { ReactNode } from "react";

import styles from "./deferred.module.css";

// Wraps a loading state so it shows only when the wait is long enough to notice.
export function Deferred({ children }: { children: ReactNode }) {
  return (
    <div className={styles.deferred} aria-busy="true">
      {children}
    </div>
  );
}
