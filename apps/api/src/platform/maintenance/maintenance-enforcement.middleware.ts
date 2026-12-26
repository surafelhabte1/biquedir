import type { IncomingHttpHeaders, ServerResponse } from "node:http";
import { prisma } from "@biquedir/database";
import { requirePlatformAdmin } from "../platform-admin.js";

type MaintenanceRequest = {
  originalUrl: string;
  url: string;
  headers: IncomingHttpHeaders;
};
type MaintenanceResponse = Pick<ServerResponse, "setHeader"> & {
  status(code: number): MaintenanceResponse;
  json(body: unknown): unknown;
};

type MaintenanceStatusRow = { enabled: boolean; scheduled_at: Date | null; enabled_at: Date | null; duration_minutes: number | null; reason: string | null };

/** Global API lock. Better Auth is mounted before this middleware and remains available. */
export async function enforceMaintenanceMode(request: MaintenanceRequest, response: MaintenanceResponse, next: () => void) {
  const path = new URL(request.originalUrl || request.url, "http://localhost").pathname;
  if (!path.startsWith("/api/") || path === "/api/maintenance/status" || path === "/api/health" || path === "/api/health/live" || path === "/api/health/ready") {
    next();
    return;
  }

  try {
    const rows = await prisma.$queryRaw<MaintenanceStatusRow[]>`
      SELECT enabled, scheduled_at, enabled_at, duration_minutes, reason
        FROM app.system_maintenance WHERE singleton_key = 'GLOBAL'`;
    const state = rows[0];
    if (!state?.enabled) {
      next();
      return;
    }

    try {
      await requirePlatformAdmin(request.headers);
      next();
      return;
    } catch {
      const endsAt = state.enabled_at && state.duration_minutes !== null
        ? new Date(state.enabled_at.getTime() + state.duration_minutes * 60_000).toISOString()
        : null;
      response.setHeader("Cache-Control", "no-store");
      response.setHeader("Retry-After", "60");
      response.status(503).json({
        code: "MAINTENANCE_MODE",
        message: "BIQUEDIR is temporarily unavailable while system maintenance is in progress.",
        maintenance: { enabled: true, reason: state.reason, enabledAt: state.enabled_at?.toISOString() ?? null, endsAt },
      });
      return;
    }
  } catch (error) {
    // Let the route report its actual database failure if maintenance state itself
    // cannot be read; this middleware must not disguise a wider database outage.
    console.error("Unable to read maintenance state", error);
    next();
  }
}
