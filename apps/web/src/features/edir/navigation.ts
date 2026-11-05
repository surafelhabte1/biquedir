import { productPath } from "../../lib/workspace";
import type { NavigationItem } from "../shell/navigation";

export function edirNavigation(
  tenantId: string,
  workspaceId?: string,
): NavigationItem[] {
  const path = productPath(tenantId, "EDIR"),
    query = workspaceId ? `?edir=${encodeURIComponent(workspaceId)}` : "";
  return [
    { label: "Overview", href: `${path}${query}`, icon: "dashboard" },
    { label: "Tenant settings", href: `/workspace/${encodeURIComponent(tenantId)}/edir/settings`, icon: "settings", group: "Administration", profileOnly: true },
    { label: "Members", href: `${path}/members${query}`, icon: "people", group: "Operations" },
    { label: "Contributions", href: `${path}/contributions${query}`, icon: "calendar", group: "Operations" },
    { label: "Obligations", href: `${path}/obligations${query}`, icon: "payments", group: "Operations" },
    { label: "Rules & Settings", href: `${path}/rules-settings${query}`, icon: "settings", group: "Governance" },
    { label: "Meetings & governance", href: `/workspace/${encodeURIComponent(tenantId)}/edir/governance${query}`, icon: "calendar", group: "Governance" },
  ];
}
