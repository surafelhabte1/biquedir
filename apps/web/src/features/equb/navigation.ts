import { equbPath } from "./presentation";
import type { NavigationItem } from "../shell/navigation";

export function equbNavigation(tenantId: string, workspaceId?: string, cycleId?: string): NavigationItem[] {
  return [
    { label: "Overview", href: equbPath(tenantId, "overview", workspaceId), icon: "dashboard" },
    { label: "Cycles", href: equbPath(tenantId, "cycles", workspaceId), icon: "calendar" },
    ...(cycleId ? [{ label: "Participants", href: equbPath(tenantId, "participants", workspaceId, cycleId), icon: "users" as const }] : []),
    { label: "Configuration", href: equbPath(tenantId, "configuration", workspaceId, cycleId), icon: "settings" },
  ];
}
