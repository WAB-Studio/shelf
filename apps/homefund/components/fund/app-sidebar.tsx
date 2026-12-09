"use client";

import type { LucideIcon } from "lucide-react";
import { ChevronDown, Plus, Settings } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  GROUP_SETTINGS_HREF,
  PRIMARY_KEYS,
  SIDEBAR_SECONDARY_KEYS,
  destinations,
  isCurrent,
  isSidebarSettingsPath,
} from "@/components/fund/destinations";
import { PrivacyToggle } from "@/components/fund/privacy-toggle";
import { SettingsPanel } from "@/components/fund/settings-panel";
import { useMovementEntry } from "@/components/transactions/movement-entry-provider";
import {
  Badge,
  Flex,
  IconButton,
  NavList,
  type NavListItem,
  NavRowButton,
  Sidebar,
  SidebarAction,
  SidebarBody,
  SidebarFoot,
  SidebarHead,
  SidebarPerson,
  SidebarSeparator,
  VisuallyHidden,
} from "@/components/ui";
import { Link as LocaleLink, usePathname } from "@/i18n/navigation";

// The stroke thickens on the current destination, which is the only weight the
// row's icon carries; the pill behind it does the rest.
function icon(Icon: LucideIcon, current: boolean) {
  return <Icon size={19} strokeWidth={current ? 2 : 1.8} />;
}

/**
 * The desktop shell: every primary screen one click away from every other, and
 * quick entry (RF-22) without leaving the screen. The Ajustes row and the person's
 * row open the same sheet. Below `sm` it does not render — the bottom bar owns
 * navigation there.
 */
export function AppSidebar({
  fundName,
  hasGroup,
  personName,
  role,
  pendingCount,
  keepSignedIn,
}: {
  fundName: string;
  hasGroup: boolean;
  personName: string;
  role: "leader" | "member" | null;
  pendingCount: number;
  keepSignedIn: string;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const { openForm } = useMovementEntry();

  // The queue's waiting count, spoken rather than left as a bare number.
  const pendingBadge = pendingCount > 0 && (
    <Badge color="amber" variant="soft" radius="full">
      <span aria-hidden>{pendingCount}</span>
      <VisuallyHidden>{t("pending", { count: pendingCount })}</VisuallyHidden>
    </Badge>
  );

  // Ajustes is a sheet, not a screen: its row lights on any settings page the
  // rows above it do not name, so every settings page marks one row.
  const settingsCurrent = pathname.startsWith("/settings") && !isSidebarSettingsPath(pathname);

  function items(keys: Parameters<typeof destinations>[0]): NavListItem[] {
    return destinations(keys, hasGroup).map(({ key, href, icon: Icon }) => {
      const current = isCurrent(pathname, href);
      return {
        key,
        href,
        icon: icon(Icon, current),
        label: t(key),
        current,
        badge: key === "inbox" ? pendingBadge || undefined : undefined,
      };
    });
  }

  return (
    <Sidebar label={t("title")} display={{ initial: "none", sm: "flex" }}>
      <SidebarHead
        title={fundName}
        action={
          <Flex align="center" gap="1">
            <PrivacyToggle size="1" />
            {/* `/settings/group` refuses a caller without one, so the chevron drops
                with it: the list already drops Miembros the same way. */}
            {hasGroup && (
            <IconButton
              asChild
              tap
              size="1"
              variant="ghost"
              color="gray"
              aria-label={t("fundSettings")}
            >
              <LocaleLink href={GROUP_SETTINGS_HREF}>
                <ChevronDown size={16} strokeWidth={2} />
              </LocaleLink>
            </IconButton>
            )}
          </Flex>
        }
      />

      <SidebarBody>
        <NavList variant="sidebar" items={items(PRIMARY_KEYS)} />
        <SidebarSeparator />
        <NavList variant="sidebar" items={items(SIDEBAR_SECONDARY_KEYS)} />
        <SettingsPanel
          hasGroup={hasGroup}
          variant="sidebar"
          keepSignedIn={keepSignedIn}
          trigger={
            <NavRowButton
              icon={icon(Settings, settingsCurrent)}
              label={t("settings")}
              current={settingsCurrent}
              aria-current={settingsCurrent ? "page" : undefined}
            />
          }
        />
      </SidebarBody>

      <SidebarFoot>
        <SidebarAction
          icon={<Plus size={18} strokeWidth={2.2} />}
          label={t("record")}
          onClick={openForm}
        />
        <SettingsPanel
          hasGroup={hasGroup}
          variant="sidebar"
          keepSignedIn={keepSignedIn}
          trigger={
            <SidebarPerson
              name={personName}
              hint={role ? t("personHintRole", { role: t(role === "leader" ? "roleLeader" : "roleMember") }) : t("personHint")}
              aria-label={t("personOpens", { name: personName })}
            />
          }
        />
      </SidebarFoot>
    </Sidebar>
  );
}
