"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { CalendarDays, FileText, History, Network, Plug } from "lucide-react";

import { Dock, DockBrand, DockLink } from "@/components/ui";
import { NEXUS_URL } from "@/lib/nexus";
import { ThemeSwitch } from "./theme-switch";

// Hoy, Notas (Papelera is inside it), Cambios, Mapa, Conexiones, each with its label; the brand before them leaves for Nexus
// and the theme sits after them (desktop only; the phone finds the theme in «Conexiones»).
export function AppNav() {
  const t = useTranslations("nav");
  const common = useTranslations("common");
  const path = usePathname();
  const links = [
    { href: "/hoy", label: t("today"), icon: <CalendarDays size={20} /> },
    { href: "/notas", label: t("notes"), icon: <FileText size={20} />, also: "/papelera" },
    { href: "/cambios", label: t("changes"), icon: <History size={20} /> },
    { href: "/", label: t("map"), icon: <Network size={20} /> },
    { href: "/claude", label: t("connections"), icon: <Plug size={20} /> },
  ];
  return (
    <Dock label={t("label")} end={<ThemeSwitch />} brand={<DockBrand href={NEXUS_URL} name={common("brand")} label={t("nexus")} />}>
      {links.map(({ also, ...link }) => {
        const within = (base: string) => path === base || path.startsWith(`${base}/`);
        return <DockLink key={link.href} {...link} current={link.href === "/" ? path === "/" : within(link.href) || (also !== undefined && within(also))} />;
      })}
    </Dock>
  );
}
