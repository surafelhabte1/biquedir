import { equbPath } from "./presentation";
import type { NavigationItem } from "../shell/navigation";

export function equbNavigation(tenantId: string, workspaceId?: string, cycleId?: string): NavigationItem[] {
  return [
    { label: "Overview", href: equbPath(tenantId, "overview", workspaceId) },
    { label: "Tenant settings", href: `/workspace/${encodeURIComponent(tenantId)}/equb/settings`, group: "Administration" },
    { label: "Cycles", href: equbPath(tenantId, "cycles", workspaceId), group: "Operations" },
    ...(cycleId ? [{ label: "Participants", href: equbPath(tenantId, "participants", workspaceId, cycleId), group: "Operations" }] : []),
    { label: "Configuration", href: equbPath(tenantId, "configuration", workspaceId, cycleId), group: "Setup" },
  ];
}
