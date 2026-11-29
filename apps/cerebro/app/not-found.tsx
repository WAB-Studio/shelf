import { getTranslations } from "next-intl/server";

import { ButtonLink, Centered, Text, Title } from "@/components/ui";

export default async function NotFound() {
  const t = await getTranslations("notFound");
  return (
    <Centered>
      <Title>{t("title")}</Title>
      <Text>{t("text")}</Text>
      <ButtonLink solid href="/">{t("back")}</ButtonLink>
    </Centered>
  );
}
