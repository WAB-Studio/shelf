"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { CalendarDays, FileText, History, Network, Plug } from "lucide-react";

import { Dock, DockLink, Mark } from "@/components/ui";
import { NEXUS_URL } from "@/lib/nexus";

// Hoy, Notas (Papelera is inside it), Cambios, Mapa, Conexiones, each with its label; the mark above them leaves for Nexus (desktop only).
export function AppNav() {
  const t = useTranslations("nav");
  const path = usePathname();
  const links = [
    { href: "/hoy", label: t("today"), icon: <CalendarDays size={20} /> },
    { href: "/notas", label: t("notes"), icon: <FileText size={20} />, also: "/papelera" },
    { href: "/cambios", label: t("changes"), icon: <History size={20} /> },
    { href: "/", label: t("map"), icon: <Network size={20} /> },
    { href: "/claude", label: t("connections"), icon: <Plug size={20} /> },
  ];
  return (
    <Dock label={t("label")}>
      <DockLink href={NEXUS_URL} label={t("nexus")} icon={<Mark label={t("nexus")} size={26} />} external desktopOnly hideLabel />
      {links.map(({ also, ...link }) => {
        const within = (base: string) => path === base || path.startsWith(`${base}/`);
        return <DockLink key={link.href} {...link} current={link.href === "/" ? path === "/" : within(link.href) || (also !== undefined && within(also))} />;
      })}
    </Dock>
  );
}
