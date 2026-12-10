import type { ReactNode } from "react";
import { Flex, Link } from "@radix-ui/themes";

import { Link as LocaleLink } from "@/i18n/navigation";
import { TapTarget } from "./tap-target";

export type NavListItem = {
  key: string;
  href: string;
  icon: ReactNode;
  label: ReactNode;
  current: boolean;
  // `href` is an absolute URL outside the app: a plain anchor, no locale prefix.
  external?: boolean;
};

/**
 * The Ajustes sheet's plain stack of links. State never lives here — a caller
 * decides which row is current and what a click does.
 */
export function NavList({
  items,
  onNavigate,
}: {
  items: NavListItem[];
  onNavigate?: () => void;
}) {
  return (
    <Flex direction="column" gap="1">
      {items.map((item) => (
        <Link
          key={item.key}
          asChild
          color={item.current ? undefined : "gray"}
          weight={item.current ? "bold" : undefined}
          highContrast={item.current}
        >
          {item.external ? (
            <a href={item.href}>
              <TapTarget align="center" gap="2">
                {item.icon}
                {item.label}
              </TapTarget>
            </a>
          ) : (
            <LocaleLink
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              onClick={onNavigate}
            >
              <TapTarget align="center" gap="2">
                {item.icon}
                {item.label}
              </TapTarget>
            </LocaleLink>
          )}
        </Link>
      ))}
    </Flex>
  );
}

