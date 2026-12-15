import type { Metadata } from "next";
import { cookies } from "next/headers";
import localFont from "next/font/local";
import "./globals.css";
import "./theme.css";
import { HistoryRefresh } from "../features/auth/history-refresh";
import { I18nProvider } from "../i18n/client";
import { dictionaryFor, getLocale } from "../i18n/server";
import { MaintenanceBoundary } from "../features/platform/maintenance-boundary";
import { PRIMARY_THEME_COOKIE, SIDEBAR_THEME_COOKIE, toPrimaryTheme, toSidebarTheme } from "../theme/theme-options";

const appSans = localFont({
  src: "./fonts/plus-jakarta-sans.woff2",
  variable: "--font-app-sans",
  weight: "200 800",
  style: "normal",
  display: "swap",
});

// Headings, brand and key figures.
const appDisplay = localFont({
  src: "./fonts/sora.woff2",
  variable: "--font-app-display",
  weight: "100 800",
  style: "normal",
  display: "swap",
});

// Amharic text. Only the Ethiopic subset, so it is fetched only when Ethiopic glyphs are on the page.
const appEthiopic = localFont({
  src: "./fonts/noto-sans-ethiopic.woff2",
  variable: "--font-app-ethiopic",
  weight: "100 900",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "BIQUEDIR",
  description: "Sign in to BIQUEDIR",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const cookieStore = await cookies();
  // Colour theme chosen in the header, applied before first paint.
  const primaryTheme = toPrimaryTheme(cookieStore.get(PRIMARY_THEME_COOKIE)?.value);
  const sidebarTheme = toSidebarTheme(cookieStore.get(SIDEBAR_THEME_COOKIE)?.value);
  return (
    <html lang={locale} data-primary={primaryTheme} data-sidebar={sidebarTheme} className={`${appSans.variable} ${appDisplay.variable} ${appEthiopic.variable}`}>
      <body>
        <I18nProvider locale={locale} messages={dictionaryFor(locale)}>
          <MaintenanceBoundary />
          <HistoryRefresh />
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
