import type { ReactNode } from "react";
import { Flex } from "@radix-ui/themes";

import { BottomNav } from "./bottom-nav";
import styles from "./page.module.css";

// The thumb-zone reserve every screen shares, ahead of the box that will sit in
// it: only the safe-area inset below `p="6"` is new here. The bar itself
// (docs/wordbook/DESIGN.md "Viewport") is fixed outside this element, so its
// own height is reserved in `.page`'s padding rather than pushed by flow.
export function Page({
  children,
  // `"reading"` caps the measure at 620px above 660px, the default every
  // prose screen keeps. `"full"` drops the cap for a list or a set of
  // controls (docs/wordbook/DESIGN.md "Viewport": Registro, Cuenta and
  // Dispositivos take the width they need, decided 2026-09-08).
  measure = "reading",
}: {
  children?: ReactNode;
  // `"panels"` keeps the reading measure up to 1280px and from there hands the whole width to `Panels`.
  // `"margin"` does the same with the wider padding of the column-and-margin screen.
  // `"session"` centres a 720px column under the header: the review, one card at a time.
  // `"sessionAside"` is `"session"` widened by a 28px gap and a 280px side column beside the 720px card.
  // `"table"` is `"full"` capped at 1100px of content: Registro's table and the buttons over its edge.
  measure?: "reading" | "full" | "table" | "panels" | "margin" | "session" | "sessionAside";
}) {
  const className = [styles.page, measure !== "reading" && styles[measure]].filter(Boolean).join(" ");
  return (
    <>
      <Flex asChild direction="column" flexGrow="1" p="6" className={className}>
        <main>{children}</main>
      </Flex>
      <BottomNav />
    </>
  );
}
