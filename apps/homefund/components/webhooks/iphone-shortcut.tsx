import { useTranslations } from "next-intl";

import { CopyField, Flex, Heading, Text } from "@/components/ui";

const STEP_COUNTS = { expense: 7, sms: 5 } as const;

// RF-186: the steps name the Shortcuts actions as iOS labels them in the person's language.
export function IphoneShortcut({ ingestUrl }: { ingestUrl: string }) {
  const t = useTranslations("webhooks.iphone");
  const tc = useTranslations("webhooks");

  return (
    <Flex direction="column" gap="4">
      <Text size="2" color="gray">{t("description")}</Text>
      <CopyField
        id="iphone-endpoint-url"
        label={tc("endpointUrlLabel")}
        value={ingestUrl}
        copyLabel={tc("copy")}
        copiedLabel={tc("copied")}
        failedLabel={tc("copyFailed")}
      />
      {(["expense", "sms"] as const).map((list) => (
        <Flex key={list} direction="column" gap="2">
          <Heading as="h3" size="2">{t(`${list}Heading`)}</Heading>
          {Array.from({ length: STEP_COUNTS[list] }, (_, i) => i + 1).map((step) => (
            <Text key={step} size="2">
              {step}. {t(`${list}Step${step}` as "expenseStep1")}
            </Text>
          ))}
        </Flex>
      ))}
      <Text size="2" color="gray">{t("result")}</Text>
    </Flex>
  );
}
