"use client";

import { Fragment, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";

import { Button, Card, Flex, Heading, Panel, PanelBlock, Separator } from "@/components/ui";
import type { MonthReview } from "@/db/queries/month-review";
import type { FixItem } from "@/lib/fund/home-lines";
import { civilDateToDate } from "@/lib/dates";

import { FixList } from "./fix-lines";
import { MonthReviewRow } from "./month-review-row";

type ReviewItem = MonthReview["items"][number];

function ReviewList({ items, creatorNames }: { items: ReviewItem[]; creatorNames: Record<string, string> }) {
  return (
    <Panel>
      {items.map((item, index) => (
        <Fragment key={`${item.rule}:${item.transactionIds.join(",")}`}>
          {index > 0 && <Separator size="4" />}
          <PanelBlock>
            <MonthReviewRow item={item} creatorNames={creatorNames} />
          </PanelBlock>
        </Fragment>
      ))}
    </Panel>
  );
}

/**
 * What stands out in the month Reportes is reading (RF-327): what is odd right now, the charges a plan repeated,
 * the automatic movements to confirm and the movements the four rules flag, the ones still to look at first and the
 * marked ones folded under «Revisados». It draws nothing when nothing stands out or was ever flagged.
 */
export function MonthStandouts({
  month,
  items,
  review,
  creatorNames,
}: {
  month: string;
  items: FixItem[];
  review: MonthReview;
  creatorNames: Record<string, string>;
}) {
  const t = useTranslations("review");
  const format = useFormatter();
  const [showReviewed, setShowReviewed] = useState(false);
  const monthName = format.dateTime(civilDateToDate(`${month}-01`), { month: "long" });
  const pending = review.items.filter((item) => !item.reviewed);
  const reviewed = review.items.filter((item) => item.reviewed);
  if (items.length === 0 && review.items.length === 0) return null;

  return (
    <Flex direction="column" gap="3" asChild>
      <section>
        <Heading as="h2" size="5">
          {t("standoutTitle", { month: monthName })}
        </Heading>

        {items.length > 0 && (
          <Card>
            <Flex direction="column" gap="1">
              <FixList items={items} />
            </Flex>
          </Card>
        )}

        {pending.length > 0 && <ReviewList items={pending} creatorNames={creatorNames} />}

        {reviewed.length > 0 && (
          <Flex direction="column" gap="2">
            <Button variant="ghost" aria-expanded={showReviewed} onClick={() => setShowReviewed((open) => !open)}>
              {t("reviewed", { count: reviewed.length })}
            </Button>
            {showReviewed && <ReviewList items={reviewed} creatorNames={creatorNames} />}
          </Flex>
        )}
      </section>
    </Flex>
  );
}
