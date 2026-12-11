import { getApiOrigin } from "./api-origin.ts";

export type PublicMaintenanceState = {
  enabled: boolean;
  scheduledAt: string | null;
  enabledAt: string | null;
  durationMinutes: number | null;
  endsAt: string | null;
  reason: string | null;
  channels: string[];
};

/** Server-side check used when a page would otherwise render the generic API outage screen. */
export async function readPublicMaintenanceState(): Promise<PublicMaintenanceState | null> {
  try {
    const response = await fetch(`${getApiOrigin()}/api/maintenance/status`, {
      cache: "no-store",
      signal: AbortSignal.timeout(800),
    });
    if (!response.ok) return null;
    const state = await response.json() as Partial<PublicMaintenanceState>;
    return typeof state.enabled === "boolean" ? state as PublicMaintenanceState : null;
  } catch {
    return null;
  }
}
