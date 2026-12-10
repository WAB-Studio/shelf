import styles from "./brand-mark.module.css";

// The parrot, WordBook's animal. Decorative: the name always sits beside it.
export function BrandMark({ size = "small" }: { size?: "small" | "large" }) {
  // eslint-disable-next-line @next/next/no-img-element -- a static SVG needs no image optimisation.
  return <img src="/parrot.svg" alt="" className={size === "large" ? styles.large : styles.small} />;
}
