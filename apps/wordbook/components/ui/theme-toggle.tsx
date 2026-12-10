"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";

import { chooseTheme, currentTheme, subscribeTheme, type ThemeChoice as Mode } from "@/lib/theme-choice";
import styles from "./theme-toggle.module.css";

const GLYPH = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

// RNL-07 in the header: one icon that switches to the other mode. The server never knows the mode,
// so the first paint draws the moon and the real one lands a commit later.
export function ThemeToggle() {
  const t = useTranslations("theme");
  const mode = useSyncExternalStore<Mode | "">(subscribeTheme, currentTheme, () => "");
  const next: Mode = mode === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label={t(next === "dark" ? "toDark" : "toLight")}
      title={t(next === "dark" ? "toDark" : "toLight")}
      onClick={() => chooseTheme(next)}
    >
      {next === "dark" ? (
        <svg {...GLYPH} aria-hidden="true">
          <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />
        </svg>
      ) : (
        <svg {...GLYPH} aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      )}
    </button>
  );
}
