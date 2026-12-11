import { getTranslations } from "next-intl/server";

import { Card, Deferred, Flex, Page, PageTitle, Panels, Skeleton } from "@/components/ui";

// The account's panels while the server reads the session: the title, the card the form lands in and the devices' side.
export default async function Loading() {
  const t = await getTranslations("account");
  return (
    <Page measure="panels">
      <Deferred>
        <Panels top={<PageTitle>{t("title")}</PageTitle>} side={<Skeleton width="100%" height="12rem" />} sideOnPhone={false}>
          <Card>
            <Flex direction="column" gap="3">
              <Skeleton width="70%" height="var(--font-size-4)" />
              <Skeleton width="90%" height="var(--font-size-2)" />
              <Skeleton width="100%" height="var(--space-7)" />
            </Flex>
          </Card>
        </Panels>
      </Deferred>
    </Page>
  );
}
