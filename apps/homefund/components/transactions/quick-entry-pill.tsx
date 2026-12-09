"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { useMovementEntry } from "@/components/transactions/movement-entry-provider";
import { Button } from "@/components/ui";

// The empty list's call to action (RF-272): a plain button that raises the movement form in place, no route
// change. The provider wraps the app layout, so the hook is always in scope wherever this renders.
export function QuickEntryPill() {
  const t = useTranslations("transactions");
  const { openForm } = useMovementEntry();

  return (
    <Button tap onClick={openForm}>
      <Plus size={16} strokeWidth={2.4} aria-hidden />
      {t("quickAction")}
    </Button>
  );
}
