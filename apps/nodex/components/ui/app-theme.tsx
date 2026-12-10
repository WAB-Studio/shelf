import type { ReactNode } from "react";
import { Theme } from "@radix-ui/themes";
import "@radix-ui/themes/styles.css";

// Light or dark comes from the class on <html> (app/layout.tsx); `app/theme.css` re-tunes the scale for both.
export function AppTheme({ children }: { children: ReactNode }) {
  return (
    <Theme appearance="inherit" accentColor="teal" grayColor="slate" radius="large" scaling="100%" hasBackground={false}>
      {children}
    </Theme>
  );
}
