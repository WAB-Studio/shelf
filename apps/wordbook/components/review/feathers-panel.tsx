"use client";

import { useTranslations } from "next-intl";

import styles from "./feathers-panel.module.css";
import { useFeathers, useReadFeathers } from "./use-feathers";

// The fan's spread: the oldest feather leans furthest left, each next one a step to the right.
const FIRST_TILT_DEG = -28;
const TILT_STEP_DEG = 12;

// The board's colours, in turn along the week.
const TONES = [styles.green, styles.honey, styles.earth, styles.leaf];

// One feather per day with a graded review: the streak, and the last seven days filled or empty.
export function FeathersPanel() {
  const t = useTranslations("review.feathers");
  useReadFeathers();
  const feathers = useFeathers();

  // No account, no connection or still loading: the review stands alone.
  if (!feathers) return null;
  const filled = feathers.week.filter(Boolean).length;

  return (
    <section aria-labelledby="review-feathers" className={styles.panel}>
      <h2 id="review-feathers" className={styles.title}>
        {t("title", { count: feathers.streak })}
      </h2>
      <div role="img" aria-label={t("week", { count: filled })} className={styles.row}>
        {feathers.week.map((on, day) => (
          <svg
            key={day}
            viewBox="0 0 16 28"
            aria-hidden="true"
            className={on ? `${styles.feather} ${TONES[day % TONES.length]}` : styles.feather}
            style={{ rotate: `${FIRST_TILT_DEG + day * TILT_STEP_DEG}deg` }}
          >
            <path className={styles.vane} d="M8 1C13 6 14 15 8 27C2 15 3 6 8 1Z" />
            <path className={styles.quill} d="M8 5v21" strokeWidth="1" />
          </svg>
        ))}
      </div>
      <p className={styles.line}>{t("line")}</p>
    </section>
  );
}
