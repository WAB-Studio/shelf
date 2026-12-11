"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui";
import { chooseTheme, readTheme, subscribeTheme, THEMES, type Theme } from "@/lib/theme";

const GLYPHS: Record<Theme, string> = {
  system: "M3 5h18v11H3zM8 20h8M12 16v4",
  light: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  dark: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z",
};

// RT-39 beside the language: one press steps system → light → dark; the glyph shows the choice in force. The server
// never knows the choice, so the first paint draws «system» and the stored one lands a commit later.
export function ThemeSwitch() {
  const t = useTranslations("common.theme");
  const mode = useSyncExternalStore(subscribeTheme, readTheme, (): Theme => "system");
  const next = THEMES[(THEMES.indexOf(mode) + 1) % THEMES.length];
  const label = t("label", { current: t(mode), next: t(next) });
  return (
    <Button quiet icon type="button" aria-label={label} title={label} onClick={() => chooseTheme(next)}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={GLYPHS[mode]} />
      </svg>
    </Button>
  );
}
