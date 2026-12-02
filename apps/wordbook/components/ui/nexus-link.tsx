import { useTranslations } from "next-intl";
import { Flex } from "@radix-ui/themes";

import { NEXUS_URL } from "@/lib/nav/nexus";

import { Link } from "./link";

// A quiet way up to the portal, in the same tab. Never a section of the bar.
export function NexusLink() {
  const t = useTranslations("nav");
  return (
    <Link muted href={NEXUS_URL} underline="hover">
      <Flex align="center" minHeight="44px">
        {t("nexus")}
      </Flex>
    </Link>
  );
}
