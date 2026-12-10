import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { IBM_Plex_Serif } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";

import { AppTheme } from "@/components/ui";
import "./theme.css";

// Interface and reading (docs/nodex/DESIGN.md «Type»).
const sans = localFont({ src: "./fonts/inter.woff2", weight: "100 900", variable: "--font-sans", display: "swap" });

// The serif ink: the wordmark, titles, note bodies and island labels.
const display = IBM_Plex_Serif({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], variable: "--font-display", display: "swap" });

// Follows the system's light or dark before the first paint, and again whenever it changes.
const THEME_SCRIPT = `try{var m=matchMedia("(prefers-color-scheme: light)"),s=function(){var c=document.documentElement.classList;c.toggle("light",m.matches);c.toggle("dark",!m.matches)};s();m.addEventListener("change",s)}catch(e){}`;

// Code.
const mono = localFont({ src: "./fonts/jetbrains-mono.woff2", weight: "100 800", variable: "--font-mono", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common");
  return { title: { template: `%s · ${t("brand")}`, default: t("brand") } };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`dark ${sans.variable} ${mono.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <NextIntlClientProvider>
          <AppTheme>{children}</AppTheme>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
