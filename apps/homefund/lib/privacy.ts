// Device-scoped «hide amounts» choice (RF-174): no React, so the hook and any plain
// module read the same source. Storage is touched here and nowhere else.
//
// The choice lives in a cookie as well as in storage: the server reads the cookie, so
// a reload paints the mask from the first frame instead of flashing the real figures.
import type { CurrencyCode } from "@/lib/currency";
import type { Locale } from "@/lib/locales";
import { formatCompactMoney, formatMoney } from "@/lib/money";
import { createStoredFlag } from "@/lib/stored-flag";

export const PRIVACY_STORAGE_KEY = "hide-amounts";

// What stands where the digits were: the currency mark and the spacing stay.
export const AMOUNT_MASK = "••••••";

// Private-use marks a Server Component wraps a figure in, so a client can find it in
// a sentence that was written before it knew whether to hide it.
const FIGURE_START = "";
const FIGURE_END = "";
const FIGURE_PATTERN = /([^]*)/g;
const DIGITS_PATTERN = /\d[\d.,\s  ]*\d|\d/;

// Same name as the storage key; the server reads it with `readHiddenCookie`.
export const PRIVACY_COOKIE = PRIVACY_STORAGE_KEY;
// A year: browsers cap a cookie's life at 400 days anyway.
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const hiddenFlag = createStoredFlag(PRIVACY_STORAGE_KEY);

function cookieSaysHidden(): boolean {
  return document.cookie.split("; ").includes(`${PRIVACY_COOKIE}=1`);
}

function writeCookie(hidden: boolean): void {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${PRIVACY_COOKIE}=${hidden ? "1" : ""}; Path=/; Max-Age=${hidden ? COOKIE_MAX_AGE : 0}; SameSite=Lax${secure}`;
}

// Either place saying «hidden» hides: a doubt between the two masks.
export function readStoredHidden(): boolean {
  return cookieSaysHidden() || hiddenFlag.read();
}

export function writeStoredHidden(hidden: boolean): void {
  writeCookie(hidden);
  hiddenFlag.write(hidden);
}

export function subscribeToPrivacy(listener: () => void): () => void {
  // A choice stored before the cookie existed gets one now, so the next load paints masked.
  if (hiddenFlag.read() && !cookieSaysHidden()) writeCookie(true);
  return hiddenFlag.subscribe(listener);
}

// Swaps the digits of an already-drawn figure for the mask, keeping the rest.
export function maskFigure(figure: string): string {
  return DIGITS_PATTERN.test(figure) ? figure.replace(DIGITS_PATTERN, AMOUNT_MASK) : figure;
}

export function formatMoneyMasked(
  minor: number,
  currency: CurrencyCode,
  locale: Locale,
  hidden: boolean,
): string {
  const figure = formatMoney(minor, currency, locale);
  return hidden ? maskFigure(figure) : figure;
}

export function formatCompactMoneyMasked(
  minor: number,
  currency: CurrencyCode,
  locale: Locale,
  hidden: boolean,
): string {
  const figure = formatCompactMoney(minor, currency, locale);
  return hidden ? maskFigure(figure) : figure;
}

// A figure drawn on the server, tagged so `revealFigures` can hide it on the client.
export function tagFigure(figure: string): string {
  return `${FIGURE_START}${figure}${FIGURE_END}`;
}

// Strips the tags from a sentence, masking each tagged figure when hidden.
export function revealFigures(text: string, hidden: boolean): string {
  return text.replace(FIGURE_PATTERN, (_, figure: string) => (hidden ? maskFigure(figure) : figure));
}
