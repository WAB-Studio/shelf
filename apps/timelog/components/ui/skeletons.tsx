import type { ReactNode } from "react";

import styles from "./ui.module.css";

// Shows only once the wait is long enough to notice, so a fast answer never flashes grey.
function Deferred({ children }: { children: ReactNode }) {
  return <div className={styles.deferred} aria-busy="true">{children}</div>;
}

// A block the answer will fill. `size` is the line it stands for: a title, a figure, a row of text or a bar.
function Bone({ size, width }: { size: "title" | "figure" | "line" | "bar"; width: string }) {
  return <span className={`${styles.bone} ${styles[`bone_${size}`]}`} style={{ width }} aria-hidden="true" />;
}

function PanelSkeleton({ rows }: { rows: number }) {
  return (
    <div className={`${styles.section} ${styles.panel}`}>
      <Bone size="line" width="40%" />
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className={`${styles.stack} ${styles.gap1}`}>
          <Bone size="line" width={`${80 - row * 10}%`} />
          <Bone size="bar" width={`${90 - row * 12}%`} />
        </div>
      ))}
    </div>
  );
}

// A day or a week while the server answers: the period's title, its figures and the two columns of panels.
export function PeriodSkeleton() {
  return (
    <Deferred>
      <div className={`${styles.stack} ${styles.gap4}`}>
        <Bone size="title" width="14rem" />
        <div className={styles.stats}>
          {[0, 1, 2, 3].map((stat) => (
            <div key={stat} className={styles.stat}>
              <Bone size="line" width="5rem" />
              <Bone size="figure" width="7rem" />
            </div>
          ))}
        </div>
        <div className={styles.columns}>
          <PanelSkeleton rows={5} />
          <PanelSkeleton rows={3} />
        </div>
      </div>
    </Deferred>
  );
}

// A form screen («Llaves», «Exportar») while the server answers: its title and a few rows in the narrow panel.
export function NarrowSkeleton() {
  return (
    <Deferred>
      <div className={styles.narrow}>
        <div className={`${styles.stack} ${styles.gap4}`}>
          <Bone size="title" width="10rem" />
          {[0, 1, 2].map((row) => (
            <Bone key={row} size="line" width={`${90 - row * 15}%`} />
          ))}
        </div>
      </div>
    </Deferred>
  );
}
