import { getLocale, getTranslations } from "next-intl/server";

import { setLocale } from "@/app/actions/locale";
import { Button } from "@/components/ui";

// One press flips the interface between Spanish and English; a globe whose label and hover name the language it goes to.
export async function LocaleSwitch() {
  const [t, locale] = await Promise.all([getTranslations("common"), getLocale()]);
  return (
    <form action={setLocale}>
      <input type="hidden" name="locale" value={locale === "en" ? "es" : "en"} />
      <Button quiet icon type="submit" aria-label={t("languageLabel")} title={t("language")}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
        </svg>
      </Button>
    </form>
  );
}
