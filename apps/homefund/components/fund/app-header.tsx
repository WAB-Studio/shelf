"use client";

import { ChevronDown, Plus, Settings } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  MORE_KEYS,
  PRIMARY_KEYS,
  destinations,
  isCurrent,
  isMorePath,
} from "@/components/fund/destinations";
import { PrivacyToggle } from "@/components/fund/privacy-toggle";
import { SettingsPanel } from "@/components/fund/settings-panel";
import { useMovementEntry } from "@/components/transactions/movement-entry-provider";
import { AppMark, Button, DropdownMenu, IconButton, VisuallyHidden } from "@/components/ui";
import { Link as LocaleLink, usePathname } from "@/i18n/navigation";

import styles from "./app-header.module.css";

/**
 * The desktop shell (from `sm` up): a 64px header across the page. The eight
 * primary screens as pills, the three lists under «Más», and on the right quick
 * entry (RF-22), the privacy switch (RF-174) and the Ajustes sheet, which also
 * holds the person and the fund's own settings. Below `sm` the bottom bar owns
 * navigation and this does not render.
 */
export function AppHeader({
  appName,
  hasGroup,
  personName,
  personHint,
  pendingCount,
  keepSignedIn,
}: {
  appName: string;
  hasGroup: boolean;
  personName: string;
  personHint: string;
  pendingCount: number;
  keepSignedIn: string;
}) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const { openForm } = useMovementEntry();

  const more = destinations(MORE_KEYS, hasGroup);
  const moreCurrent = isMorePath(pathname);
  // Ajustes is a sheet, not a screen: it lights on any settings page «Más» does not name.
  const settingsCurrent = pathname.startsWith("/settings") && !moreCurrent;

  return (
    <header className={styles.header}>
      <LocaleLink href="/" className={styles.brand}>
        <AppMark size={28} />
        <span className={styles.brandName}>{appName}</span>
      </LocaleLink>

      <nav aria-label={t("title")} className={styles.nav}>
        {destinations(PRIMARY_KEYS, hasGroup).map(({ key, href }) => {
          const current = isCurrent(pathname, href);
          return (
            <LocaleLink
              key={key}
              href={href}
              className={styles.pill}
              data-current={current || undefined}
              aria-current={current ? "page" : undefined}
            >
              {t(key)}
              {key === "inbox" && pendingCount > 0 && (
                <>
                  <span aria-hidden className={styles.count}>
                    {pendingCount}
                  </span>
                  <VisuallyHidden>{t("pending", { count: pendingCount })}</VisuallyHidden>
                </>
              )}
            </LocaleLink>
          );
        })}

        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            <button type="button" className={styles.pill} data-current={moreCurrent || undefined}>
              {t("more")}
              <ChevronDown size={15} strokeWidth={2} aria-hidden />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="start">
            {more.map(({ key, href, icon: Icon }) => (
              <DropdownMenu.Item key={key} asChild>
                <LocaleLink href={href} aria-current={isCurrent(pathname, href) ? "page" : undefined}>
                  <Icon size={16} aria-hidden />
                  {t(key)}
                </LocaleLink>
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </nav>

      <div className={styles.actions}>
        <Button type="button" tap={false} onClick={openForm}>
          <Plus size={16} strokeWidth={2.2} aria-hidden />
          {t("record")}
        </Button>
        <PrivacyToggle />
        <SettingsPanel
          hasGroup={hasGroup}
          variant="header"
          keepSignedIn={keepSignedIn}
          person={{ name: personName, hint: personHint }}
          trigger={
            <IconButton
              type="button"
              tap={false}
              variant={settingsCurrent ? "soft" : "ghost"}
              color={settingsCurrent ? undefined : "gray"}
              aria-label={t("settings")}
              aria-current={settingsCurrent ? "page" : undefined}
            >
              <Settings size={17} aria-hidden />
            </IconButton>
          }
        />
      </div>
    </header>
  );
}
