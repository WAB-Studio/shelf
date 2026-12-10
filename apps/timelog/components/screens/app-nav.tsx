"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { Nav, TextLink } from "@/components/ui";

const NEXUS_URL = "https://shelfhome.vercel.app";

// «Hoy», «Semana», «Llaves» and «Nexus» (the way up to the portal, same tab): at the foot on the phone, beside the name in the header on the desktop.
export function AppNav() {
  const t = useTranslations("time.nav");
  const path = usePathname();
  const links = [
    { href: "/", label: t("today") },
    { href: "/semana", label: t("week") },
    { href: "/llaves", label: t("keys") },
  ];
  return (
    <Nav label={t("label")}>
      {links.map((link) => (
        <TextLink key={link.href} pill href={link.href} current={path === link.href || (link.href === "/semana" && path === "/exportar")}>
          {link.label}
        </TextLink>
      ))}
      <TextLink pill href={NEXUS_URL}>
        {t("nexus")}
      </TextLink>
    </Nav>
  );
}
