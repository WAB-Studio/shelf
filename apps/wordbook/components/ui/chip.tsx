import type { ReactNode } from "react";

import styles from "./chip.module.css";

// A small rounded status, as the redesign draws "Aprendiendo": honey ground, brown ink.
export function Chip({ children }: { children?: ReactNode }) {
  return <span className={styles.chip}>{children}</span>;
}
