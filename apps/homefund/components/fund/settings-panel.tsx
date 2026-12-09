"use client";

import type { ReactNode } from "react";
import { LayoutGrid } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { KeepSignedInSelect } from "@/components/auth/keep-signed-in-select";
import { SignOutButton } from "@/components/auth/sign-out-button";
import {
  FUND_SETTINGS,
  SHEET_KEYS,
  destinations,
  isCurrent,
  type DestinationKey,
} from "@/components/fund/destinations";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Flex, NavPanel, NavList, type NavListItem, Separator, Text } from "@/components/ui";
import { usePathname } from "@/i18n/navigation";
import { NEXUS_URL } from "@/lib/nexus";

/**
 * The destinations the rail leaves out and the preferences, behind one trigger. The
 * bottom bar's sheet (`phone`) leads with Planeación and Reportes, which it has no
 * rail for; the sidebar's sheet holds only what its rows do not (RNF-08).
 */
export function SettingsPanel({
  hasGroup,
  variant,
  keepSignedIn,
  trigger,
}: {
  hasGroup: boolean;
  variant: keyof typeof SHEET_KEYS;
  // The stored «Mantener la sesión abierta» choice (RF-190), which both sheets hold.
  keepSignedIn: string;
  trigger: ReactNode;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [renderedPathname, setRenderedPathname] = useState(pathname);

  // Closes the panel on any navigation, the browser back gesture included.
  if (pathname !== renderedPathname) {
    setRenderedPathname(pathname);
    setOpen(false);
  }

  const listOf = (keys: readonly DestinationKey[]): NavListItem[] =>
    destinations(keys, hasGroup).map(({ key, href, icon: Icon }) => ({
      key,
      href,
      icon: <Icon size={18} />,
      label: t(key),
      current: isCurrent(pathname, href),
    }));

  const lead = listOf(SHEET_KEYS[variant].lead);
  const rest = listOf(SHEET_KEYS[variant].rest);

  // The phone has no rail; from `sm` up the chevron beside the fund name owns this row.
  const fundItems: NavListItem[] =
    hasGroup && variant === "phone"
      ? [
          {
            key: FUND_SETTINGS.key,
            href: FUND_SETTINGS.href,
            icon: <FUND_SETTINGS.icon size={18} />,
            label: <Text weight="bold">{t(FUND_SETTINGS.key)}</Text>,
            current: pathname === FUND_SETTINGS.href,
          },
        ]
      : [];

  return (
    <NavPanel
      open={open}
      onOpenChange={setOpen}
      title={t("settings")}
      closeLabel={t("close")}
      trigger={trigger}
    >
      {lead.length > 0 && (
        <>
          <NavList items={lead} onNavigate={() => setOpen(false)} />
          <Separator size="4" />
        </>
      )}
      <NavList items={[...fundItems, ...rest]} onNavigate={() => setOpen(false)} />
      <Separator size="4" />
      <NavList
        items={[{ key: "nexus", href: NEXUS_URL, icon: <LayoutGrid size={18} />, label: t("nexus"), current: false, external: true }]}
      />
      <Flex direction="column" gap="2">
        <ThemeSwitcher width="100%" showText />
        <KeepSignedInSelect saved={keepSignedIn} width="100%" />
        <SignOutButton />
      </Flex>
    </NavPanel>
  );
}
