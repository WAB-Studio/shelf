import NextLink from "next/link";

import styles from "./feather-link.module.css";

// A feather icon linking to the review; `label` names it.
export function FeatherLink({ label }: { label: string }) {
  return (
    <NextLink href="/repaso" prefetch={false} className={styles.link} aria-label={label} title={label}>
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20 4C11 4 6 9 6 18l-2 2" />
        <path d="M6 18c6 0 11-4 12-10M10 14h5" />
      </svg>
    </NextLink>
  );
}
