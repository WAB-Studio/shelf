import type { ReactNode } from "react";
import { Theme } from "@radix-ui/themes";
import "@radix-ui/themes/styles.css";

// One face, fixed once for the whole app (DESIGN «Colour»); `app/theme.css` re-tunes its scale.
export function AppTheme({ children }: { children: ReactNode }) {
  return (
    <Theme appearance="dark" accentColor="teal" grayColor="slate" radius="large" scaling="100%" hasBackground={false}>
      {children}
    </Theme>
  );
}
