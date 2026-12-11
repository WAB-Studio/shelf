import type { ReactNode } from "react";
import { Skeleton } from "@radix-ui/themes";

import { NoteFrame } from "./note-parts";
import styles from "./ui.module.css";

// Shows only once the wait is long enough to notice, so a fast answer never flashes grey.
function Deferred({ children }: { children: ReactNode }) {
  return <div className={styles.deferred} aria-busy="true">{children}</div>;
}

// A reading screen while the server answers: the title and its line over a column of note rows.
export function PageSkeleton() {
  return (
    <Deferred>
      <div className={styles.page}>
        <div className={styles.stackTight}>
          <Skeleton width="12rem" height="var(--font-size-7)" />
          <Skeleton width="20rem" maxWidth="100%" height="var(--font-size-2)" />
        </div>
        <div className={styles.stack}>
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className={styles.stackTight}>
              <Skeleton width="40%" height="var(--font-size-4)" />
              <Skeleton width="70%" height="var(--font-size-2)" />
            </div>
          ))}
        </div>
      </div>
    </Deferred>
  );
}

// A note while the server answers: the bar, the title and the first lines of the body, the margin left empty.
export function NoteSkeleton() {
  return (
    <Deferred>
      <NoteFrame margin={null}>
        <Skeleton width="8rem" height="var(--space-6)" />
        <Skeleton width="60%" height="var(--font-size-8)" />
        {["100%", "92%", "96%", "70%"].map((width) => (
          <Skeleton key={width} width={width} height="var(--font-size-3)" />
        ))}
      </NoteFrame>
    </Deferred>
  );
}

// A screen with no dock while the server answers: its card, a title and a few lines.
export function CenteredSkeleton() {
  return (
    <Deferred>
      <main className={styles.center}>
        <div className={styles.card}>
          <div className={styles.stack}>
            <Skeleton width="60%" height="var(--font-size-6)" />
            {["100%", "90%", "75%"].map((width) => (
              <Skeleton key={width} width={width} height="var(--font-size-2)" />
            ))}
            <Skeleton width="8rem" height="var(--space-6)" />
          </div>
        </div>
      </main>
    </Deferred>
  );
}
