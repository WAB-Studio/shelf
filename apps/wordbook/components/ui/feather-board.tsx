import styles from "./feather-board.module.css";

// The fan's spread: the oldest feather leans furthest left, each next one a step to the right.
const FIRST_TILT_DEG = -28;
const TILT_STEP_DEG = 12;

// The board's colours, in turn along the week.
const TONES = [styles.green, styles.honey, styles.earth, styles.leaf];

type FeatherBoardProps = {
  title: string;
  weekLabel: string;
  line: string;
  /** One entry per day, oldest first: whether that day has a feather. */
  week: boolean[];
};

export function FeatherBoard({ title, weekLabel, line, week }: FeatherBoardProps) {
  return (
    <section aria-labelledby="review-feathers" className={styles.panel}>
      <h2 id="review-feathers" className={styles.title}>
        {title}
      </h2>
      <div role="img" aria-label={weekLabel} className={styles.row}>
        {week.map((on, day) => (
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
      <p className={styles.line}>{line}</p>
    </section>
  );
}
