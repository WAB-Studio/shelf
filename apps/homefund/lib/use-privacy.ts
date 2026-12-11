"use client";

import { createContext, createElement, useCallback, useContext, useSyncExternalStore, type ReactNode } from "react";

import type { CurrencyCode } from "@/lib/currency";
import type { Locale } from "@/lib/locales";
import {
  formatCompactMoneyMasked,
  formatMoneyMasked,
  readStoredHidden,
  revealFigures,
  subscribeToPrivacy,
  writeStoredHidden,
} from "@/lib/privacy";

// What the server read from the request's cookie. The server and the hydration pass
// both draw from it, so a hidden choice is masked from the first paint. With no
// provider above, nothing is known, and the figures start masked.
const ServerHidden = createContext(true);

export function PrivacyProvider({ hidden, children }: { hidden: boolean; children: ReactNode }) {
  return createElement(ServerHidden.Provider, { value: hidden }, children);
}

export function usePrivacy() {
  const serverHidden = useContext(ServerHidden);
  const hidden = useSyncExternalStore(subscribeToPrivacy, readStoredHidden, () => serverHidden);
  const toggle = useCallback(() => writeStoredHidden(!readStoredHidden()), []);
  return { hidden, toggle };
}

// `formatMoney`'s own signature, so a call site swaps one name for the other.
export function useMoneyText() {
  const { hidden } = usePrivacy();
  return useCallback(
    (minor: number, currency: CurrencyCode, locale: Locale) =>
      formatMoneyMasked(minor, currency, locale, hidden),
    [hidden],
  );
}

export function useCompactMoneyText() {
  const { hidden } = usePrivacy();
  return useCallback(
    (minor: number, currency: CurrencyCode, locale: Locale) =>
      formatCompactMoneyMasked(minor, currency, locale, hidden),
    [hidden],
  );
}

// For text a Server Component wrote with `tagFigure` around its figures.
export function useFigureText() {
  const { hidden } = usePrivacy();
  return useCallback((text: string) => revealFigures(text, hidden), [hidden]);
}

