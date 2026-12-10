"use client";

import { useTranslations } from "next-intl";

import { FeatherBoard } from "@/components/ui";

import { useFeathers, useReadFeathers } from "./use-feathers";

// One feather per day with a graded review: the streak, and the last seven days filled or empty.
export function FeathersPanel() {
  const t = useTranslations("review.feathers");
  useReadFeathers();
  const feathers = useFeathers();

  // No account, no connection or still loading: the review stands alone.
  if (!feathers) return null;

  return (
    <FeatherBoard
      title={t("title", { count: feathers.streak })}
      weekLabel={t("week", { count: feathers.week.filter(Boolean).length })}
      line={t("line")}
      week={feathers.week}
    />
  );
}
