import { equbPath } from "./presentation";
import type { NavigationItem } from "../shell/navigation";

export function equbNavigation(tenantId: string, workspaceId?: string): NavigationItem[] {
  return [
    { label: "Overview", href: equbPath(tenantId, "overview", workspaceId), icon: "dashboard" },
    { label: "Tenant settings", href: `/workspace/${encodeURIComponent(tenantId)}/equb/settings`, icon: "settings", group: "Administration", profileOnly: true },
    { label: "Cycles", href: equbPath(tenantId, "cycles", workspaceId), icon: "calendar", group: "Operations" },
  ];
}
