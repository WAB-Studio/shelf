"use client";

import NextLink from "next/link";
import { useTranslations } from "next-intl";

import styles from "./feathers-link.module.css";
import { useFeathers } from "./use-feathers";

// The header's feather icon: the way to the review, named for the streak. Nothing with no account.
export function FeathersLink() {
  const t = useTranslations("review.feathers");
  const feathers = useFeathers();
  if (!feathers) return null;
  const label = t("header", { count: feathers.streak });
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
