import { getTranslations } from "next-intl/server";

import { StudySkeleton } from "@/components/log/history-list";
import { Card, Deferred, Flex, Page, PageTitle } from "@/components/ui";

// The record's own loading state (four rows under the lead card) for the wait on the server, before the list reads the device.
export default async function Loading() {
  const t = await getTranslations("log");
  return (
    <Page measure="table">
      <Deferred>
        <Flex direction="column" gap="6">
          <Card>
            <PageTitle>{t("title")}</PageTitle>
          </Card>
          <StudySkeleton />
        </Flex>
      </Deferred>
    </Page>
  );
}
