"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";

import { ThemeMenu } from "@/components/ui";
import { chooseTheme, readTheme, subscribeTheme } from "@/lib/theme";

// RC-98: System, Light or Dark. The server cannot read the choice, so it renders «Sistema» until hydration.
export function ThemeSwitch({ phone }: { phone?: boolean }) {
  const t = useTranslations("theme");
  const value = useSyncExternalStore(subscribeTheme, readTheme, () => "system" as const);
  return <ThemeMenu label={t("label")} names={{ system: t("system"), light: t("light"), dark: t("dark") }} value={value} onChange={chooseTheme} phone={phone} />;
}
