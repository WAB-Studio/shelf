import { getTranslations } from "next-intl/server";

import { AppHeader } from "@/components/screens/app-header";
import { Narrow, Page, Stack, Text, TextLink, Title } from "@/components/ui";

export default async function NotFound() {
  const t = await getTranslations("time.notFound");
  return (
    <Page header={<AppHeader signedIn={false} />}>
      <Narrow>
        <Stack gap={4}>
          <Title>{t("title")}</Title>
          <Text as="p">{t("text")}</Text>
          <TextLink button href="/">{t("back")}</TextLink>
        </Stack>
      </Narrow>
    </Page>
  );
}
