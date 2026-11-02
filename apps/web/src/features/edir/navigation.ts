import { productPath } from "../../lib/workspace";
import type { NavigationItem } from "../shell/navigation";

export function edirNavigation(
  tenantId: string,
  workspaceId?: string,
): NavigationItem[] {
  const path = productPath(tenantId, "EDIR"),
    query = workspaceId ? `?edir=${encodeURIComponent(workspaceId)}` : "";
  return [
    { label: "Overview", href: `${path}${query}` },
    { label: "Tenant settings", href: `/workspace/${encodeURIComponent(tenantId)}/edir/settings`, group: "Administration" },
    { label: "Members", href: `${path}/members${query}`, group: "Operations" },
    {
      label: "Rules & Bylaws",
      href: `${path}/rules-and-bylaws${query}`,
      group: "Governance",
    },
  ];
}
