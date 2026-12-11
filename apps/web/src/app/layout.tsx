import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { HistoryRefresh } from "../features/auth/history-refresh";
import { I18nProvider } from "../i18n/client";
import { getLocale } from "../i18n/server";
import { MaintenanceBoundary } from "../features/platform/maintenance-boundary";

const appSans = localFont({
  src: "./fonts/plus-jakarta-sans.woff2",
  variable: "--font-app-sans",
  weight: "200 800",
  style: "normal",
  display: "swap",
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
  return (
    <html lang={locale} className={appSans.variable}>
      <body>
        <I18nProvider locale={locale}>
          <MaintenanceBoundary />
          <HistoryRefresh />
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
