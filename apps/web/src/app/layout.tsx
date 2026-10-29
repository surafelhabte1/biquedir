import type { Metadata } from "next";
import "./globals.css";
import { HistoryRefresh } from "../features/auth/history-refresh";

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
    <html lang="en">
      <body>
        <HistoryRefresh />
        {children}
      </body>
    </html>
  );
}
