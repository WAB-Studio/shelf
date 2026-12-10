import type { ComponentProps, ComponentPropsWithoutRef, ReactNode } from "react";
import { forwardRef } from "react";
import { VisuallyHidden } from "@radix-ui/themes";

import { Link as LocaleLink } from "@/i18n/navigation";
import { AppMark } from "./app-mark";
import styles from "./app-bar.module.css";

type Href = ComponentProps<typeof LocaleLink>["href"];

/** The desktop header: brand, the screens as pills, and the actions on the right. Hidden below `sm`. */
export function AppBar({ children }: { children: ReactNode }) {
  return <header className={styles.header}>{children}</header>;
}

export function AppBarBrand({ href, name }: { href: Href; name: string }) {
  return (
    <LocaleLink href={href} className={styles.brand}>
      <AppMark size={28} />
      <span className={styles.brandName}>{name}</span>
    </LocaleLink>
  );
}

export function AppBarNav({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className={styles.nav}>
      {children}
    </nav>
  );
}

/** A screen as a pill; the current one is lime and announced as the page. */
export function AppBarPill({ href, current, children }: { href: Href; current: boolean; children: ReactNode }) {
  return (
    <LocaleLink
      href={href}
      className={styles.pill}
      data-current={current || undefined}
      aria-current={current ? "page" : undefined}
    >
      {children}
    </LocaleLink>
  );
}

// A pill that opens a menu: it forwards the ref and the props a trigger clones onto it.
export const AppBarMenuPill = forwardRef<
  HTMLButtonElement,
  { current: boolean } & Omit<ComponentPropsWithoutRef<"button">, "style" | "className">
>(function AppBarMenuPill({ current, ...props }, ref) {
  return <button ref={ref} type="button" className={styles.pill} data-current={current || undefined} {...props} />;
});

/** A pill's count, shown as a badge; `label` is what a screen reader hears instead. */
export function AppBarCount({ count, label }: { count: number; label: string }) {
  return (
    <>
      <span aria-hidden className={styles.count}>
        {count}
      </span>
      <VisuallyHidden>{label}</VisuallyHidden>
    </>
  );
}

export function AppBarActions({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}
