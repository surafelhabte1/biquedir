import type { NextConfig } from "next";

const apiOrigin = new URL(process.env.BIQUEDIR_API_ORIGIN ?? "http://localhost:3000");
if (!["http:", "https:"].includes(apiOrigin.protocol) || apiOrigin.username || apiOrigin.password || apiOrigin.href !== `${apiOrigin.origin}/`) {
  throw new Error("BIQUEDIR_API_ORIGIN must be an HTTP(S) origin without credentials or a path.");
}

const config: NextConfig = {
  // Isolate the local acceptance harness from an already running developer server.
  distDir: process.env.BIQUEDIR_EQUB_BROWSER_CHECK === "1" ? ".next/equb-browser-check" : ".next",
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
      { source: "/api/equb/:path*", destination: `${apiOrigin.origin}/api/equb/:path*` },
      { source: "/api/platform/tenants/:tenantId/settings", destination: `${apiOrigin.origin}/api/platform/tenants/:tenantId/settings` },
      { source: "/api/platform/tenants/:tenantId/persons/:path*", destination: `${apiOrigin.origin}/api/platform/tenants/:tenantId/persons/:path*` },
    ];
  },
};
export default config;
