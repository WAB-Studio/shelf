import type { ReactNode } from "react";
import { Theme } from "@radix-ui/themes";

// The palette (the accent ramp is retinted forest green in app/theme.css; `radius="large"` rounds controls without pills), fixed once for the whole app; no screen passes or overrides these.
export function AppTheme({ children }: { children?: ReactNode }) {
  return (
    <Theme
      accentColor="blue"
      grayColor="slate"
      radius="large"
      scaling="100%"
    >
      {children}
    </Theme>
  );
}
