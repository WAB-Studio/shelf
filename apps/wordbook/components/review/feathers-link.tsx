"use client";

import { useTranslations } from "next-intl";

// Straight from the file: the ui index re-exports BottomNav, which imports this link.
import { FeatherLink } from "@/components/ui/feather-link";

import { useFeathers } from "./use-feathers";

// The header's feather icon: the way to the review, named for the streak. Nothing with no account.
export function FeathersLink() {
  const t = useTranslations("review.feathers");
  const feathers = useFeathers();
  if (!feathers) return null;
  return <FeatherLink label={t("header", { count: feathers.streak })} />;
}
