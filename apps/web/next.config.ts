import type { NextConfig } from "next";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

// Load the repository's shared configuration for direct commands such as
// `pnpm dev` inside apps/web. Existing shell-provided values take precedence.
const rootEnvFile = resolve(process.cwd(), "../../.env");
if (existsSync(rootEnvFile)) process.loadEnvFile(rootEnvFile);

const configuredApiOrigin = process.env.API_ORIGIN;
if (!configuredApiOrigin) throw new Error("API_ORIGIN must be configured.");
const apiOrigin = new URL(configuredApiOrigin);
if (!["http:", "https:"].includes(apiOrigin.protocol) || apiOrigin.username || apiOrigin.password || apiOrigin.href !== `${apiOrigin.origin}/`) {
  throw new Error("API_ORIGIN must be an HTTP(S) origin without credentials or a path.");
}

const config: NextConfig = {
  experimental: {
    // Keep visited pages in the browser's page cache for 30 seconds, so going back to a page
    // you just left shows it instantly instead of fetching it again. Saving data still
    // refreshes the page (router.refresh() clears this cache).
    staleTimes: { dynamic: 30 },
  },
  // Isolate the local acceptance harness from an already running developer server.
  distDir: process.env.BIQUEDIR_EQUB_BROWSER_CHECK === "1" ? ".next/equb-browser-check" : ".next",
  turbopack: {
    rules: {
      // The shared packages import "./x.js" for files that are "./x.ts" (Node ES module style).
      // Map those for Turbopack, as extensionAlias does for webpack below.
      "*.ts": {
        condition: { path: /^packages\// },
        loaders: [resolve(process.cwd(), "tools/ts-extension-loader.cjs")],
      },
    },
  },
  webpack(webpackConfig) {
    webpackConfig.resolve.extensionAlias = {
      ...webpackConfig.resolve.extensionAlias,
      ".js": [".ts", ".tsx", ".js"],
    };
    return webpackConfig;
  },
  async rewrites() {
    return [
      { source: "/api/auth/:path*", destination: `${apiOrigin.origin}/api/auth/:path*` },
      { source: "/api/registration-requests/login-status", destination: `${apiOrigin.origin}/api/registration-requests/login-status` },
      { source: "/api/registration-requests", destination: `${apiOrigin.origin}/api/registration-requests` },
      { source: "/api/platform/workspaces/:path*", destination: `${apiOrigin.origin}/api/platform/workspaces/:path*` },
      { source: "/api/platform/subscription-plans/:path*", destination: `${apiOrigin.origin}/api/platform/subscription-plans/:path*` },
      { source: "/api/platform/notification-templates/:path*", destination: `${apiOrigin.origin}/api/platform/notification-templates/:path*` },
      { source: "/api/platform/notification-templates", destination: `${apiOrigin.origin}/api/platform/notification-templates` },
      { source: "/api/platform/backups/:path*", destination: `${apiOrigin.origin}/api/platform/backups/:path*` },
      { source: "/api/platform/backups", destination: `${apiOrigin.origin}/api/platform/backups` },
      { source: "/api/maintenance/:path*", destination: `${apiOrigin.origin}/api/maintenance/:path*` },
      { source: "/api/platform/maintenance/:path*", destination: `${apiOrigin.origin}/api/platform/maintenance/:path*` },
      { source: "/api/platform/support-access", destination: `${apiOrigin.origin}/api/platform/support-access` },
      { source: "/api/platform/support-access/:path*", destination: `${apiOrigin.origin}/api/platform/support-access/:path*` },
      { source: "/api/support-access/:path*", destination: `${apiOrigin.origin}/api/support-access/:path*` },
      { source: "/api/profile-photos/:path*", destination: `${apiOrigin.origin}/api/profile-photos/:path*` },
      { source: "/api/member-portal/:path*", destination: `${apiOrigin.origin}/api/member-portal/:path*` },
      { source: "/api/notifications/:path*", destination: `${apiOrigin.origin}/api/notifications/:path*` },
      { source: "/api/platform/notifications", destination: `${apiOrigin.origin}/api/platform/notifications` },
      { source: "/api/platform/notifications/:path*", destination: `${apiOrigin.origin}/api/platform/notifications/:path*` },
      { source: "/api/equb/:path*", destination: `${apiOrigin.origin}/api/equb/:path*` },
      { source: "/api/edir/:path*", destination: `${apiOrigin.origin}/api/edir/:path*` },
      { source: "/api/platform/tenants/:tenantId/settings", destination: `${apiOrigin.origin}/api/platform/tenants/:tenantId/settings` },
      { source: "/api/platform/tenants/:tenantId/subscription", destination: `${apiOrigin.origin}/api/platform/tenants/:tenantId/subscription` },
      { source: "/api/platform/tenants/:tenantId/subscription/available-plans", destination: `${apiOrigin.origin}/api/platform/tenants/:tenantId/subscription/available-plans` },
      { source: "/api/platform/tenants/:tenantId/subscription/requests", destination: `${apiOrigin.origin}/api/platform/tenants/:tenantId/subscription/requests` },
      { source: "/api/platform/tenants/:tenantId/persons/:path*", destination: `${apiOrigin.origin}/api/platform/tenants/:tenantId/persons/:path*` },
      // Evidence uploads and downloads are made straight from the browser.
      { source: "/api/platform/tenants/:tenantId/files/:path*", destination: `${apiOrigin.origin}/api/platform/tenants/:tenantId/files/:path*` },
      { source: "/api/platform/tenants/:tenantId/members/:path*", destination: `${apiOrigin.origin}/api/platform/tenants/:tenantId/members/:path*` },
    ];
  },
};
export default config;
