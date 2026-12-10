import type { ReactNode } from "react";

import styles from "./wordmark.module.css";

// The name in Nunito, beside the parrot in the header.
export function Wordmark({ children }: { children: ReactNode }) {
  return <span className={styles.mark}>{children}</span>;
}
