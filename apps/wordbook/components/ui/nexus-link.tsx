import { useTranslations } from "next-intl";

import { NEXUS_URL } from "@/lib/nav/nexus";

import { TapTarget } from "./tap-target";
import { Link } from "./link";

// A quiet way up to the portal, in the same tab. Never a section of the bar.
export function NexusLink() {
  const t = useTranslations("nav");
  return (
    <Link muted href={NEXUS_URL} underline="hover">
      <TapTarget align="center">{t("nexus")}</TapTarget>
    </Link>
  );
}
