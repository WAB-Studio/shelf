"use client";

import type { ReactNode } from "react";
import { LayoutGrid } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { KeepSignedInSelect } from "@/components/auth/keep-signed-in-select";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { FUND_SETTINGS, SETTINGS_KEYS, destinations } from "@/components/fund/destinations";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Box, Flex, NavPanel, NavList, type NavListItem, Separator, Text } from "@/components/ui";
import { usePathname } from "@/i18n/navigation";
import { NEXUS_URL } from "@/lib/nexus";

/**
 * The secondary destinations and the preferences, behind one trigger. Both the
 * bottom bar and the sidebar open this same panel, so a destination reaches
 * every viewport the moment it enters the catalogue (RNF-08).
 */
export function SettingsPanel({
  hasGroup,
  keepSignedIn,
  trigger,
}: {
  hasGroup: boolean;
  // The stored «Mantener la sesión abierta» choice (RF-190), for the phone, which has no Ajustes screen; the sidebar omits it.
  keepSignedIn?: string;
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

  const items = destinations(SETTINGS_KEYS, hasGroup).map(
    ({ key, href, icon: Icon }) => ({
      key,
      href,
      icon: <Icon size={18} />,
      label: t(key),
      current: pathname === href,
    }),
  );

  // The phone has no rail; from `sm` up the chevron beside the fund name owns this row.
  const fundItems: NavListItem[] = hasGroup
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
      {fundItems.length > 0 && (
        <Box display={{ initial: "block", sm: "none" }}>
          <NavList items={fundItems} onNavigate={() => setOpen(false)} />
        </Box>
      )}
      <NavList items={items} onNavigate={() => setOpen(false)} />
      <Separator size="4" />
      <NavList
        items={[{ key: "nexus", href: NEXUS_URL, icon: <LayoutGrid size={18} />, label: t("nexus"), current: false, external: true }]}
      />
      <Flex direction="column" gap="2">
        <ThemeSwitcher width="100%" showText />
        {keepSignedIn !== undefined && <KeepSignedInSelect saved={keepSignedIn} width="100%" />}
        <SignOutButton />
      </Flex>
    </NavPanel>
  );
}
