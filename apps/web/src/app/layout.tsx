import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { HistoryRefresh } from "../features/auth/history-refresh";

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

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={appSans.variable}>
      <body>
        <HistoryRefresh />
        {children}
      </body>
    </html>
  );
}
