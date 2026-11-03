import { equbPath } from "./presentation";
import type { NavigationItem } from "../shell/navigation";

export function equbNavigation(tenantId: string, workspaceId?: string, cycleId?: string): NavigationItem[] {
  return [
    { label: "Overview", href: equbPath(tenantId, "overview", workspaceId), icon: "dashboard" },
    { label: "Tenant settings", href: `/workspace/${encodeURIComponent(tenantId)}/equb/settings`, icon: "settings", group: "Administration", profileOnly: true },
    { label: "Cycles", href: equbPath(tenantId, "cycles", workspaceId), icon: "calendar", group: "Operations" },
    ...(cycleId ? [{ label: "Participants", href: equbPath(tenantId, "participants", workspaceId, cycleId), icon: "users" as const, group: "Operations" }] : []),
    { label: "Configuration", href: equbPath(tenantId, "configuration", workspaceId, cycleId), icon: "settings", group: "Setup" },
  ];
}
