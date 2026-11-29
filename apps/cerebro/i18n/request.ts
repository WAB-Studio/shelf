import { getRequestConfig } from "next-intl/server";

// Spanish only and no routing: nothing in the URL or a cookie changes the language.
export default getRequestConfig(async () => ({
  locale: "es",
  messages: (await import("../messages/es.json")).default,
}));
