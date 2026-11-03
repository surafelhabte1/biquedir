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
    {
      label: "Rules & Bylaws",
      href: `${path}/rules-and-bylaws${query}`,
      icon: "book",
      group: "Governance",
    },
  ];
}
