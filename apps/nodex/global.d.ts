import type messages from "./messages/es.json";

// The one language `i18n/request.ts` serves.
declare module "next-intl" {
  interface AppConfig {
    Locale: "es";
    Messages: typeof messages;
  }
}
