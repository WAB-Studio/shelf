"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { CalendarDays, Download, FileText, LayoutGrid, Network, Sparkles } from "lucide-react";

import { Dock, DockLink } from "@/components/ui";
import { NEXUS_URL } from "@/lib/nexus";

// Hoy, Notas, Mapa, Claude, Exportar, then Nexus: the dock from 700, the bottom bar under it without «Exportar».
export function AppNav() {
  const t = useTranslations("nav");
  const path = usePathname();
  const links = [
    { href: "/hoy", label: t("today"), icon: <CalendarDays size={20} /> },
    { href: "/notas", label: t("notes"), icon: <FileText size={20} /> },
    { href: "/", label: t("map"), icon: <Network size={20} /> },
    { href: "/claude", label: t("claude"), icon: <Sparkles size={20} /> },
    { href: "/exportar", label: t("export"), icon: <Download size={20} />, desktopOnly: true },
  ];
  return (
    <Dock label={t("label")}>
      {links.map((link) => (
        <DockLink key={link.href} {...link} current={link.href === "/" ? path === "/" : path === link.href || path.startsWith(`${link.href}/`)} />
      ))}
      <DockLink href={NEXUS_URL} label={t("nexus")} icon={<LayoutGrid size={20} />} external />
    </Dock>
  );
}
