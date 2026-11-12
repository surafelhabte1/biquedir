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
    { label: "Audit log", href: `/workspace/${encodeURIComponent(tenantId)}/edir/audit-log${query}`, icon: "book", group: "Administration" },
    { label: "Tenant settings", href: `/workspace/${encodeURIComponent(tenantId)}/edir/settings`, icon: "settings", group: "Administration", profileOnly: true },
    { label: "Members", href: `${path}/members${query}`, icon: "people", group: "Operations" },
    { label: "Contributions", href: `${path}/contributions${query}`, icon: "contribution", group: "Operations" },
    { label: "Obligations", href: `${path}/obligations${query}`, icon: "payments", group: "Operations" },
    { label: "Income", href: `${path}/income${query}`, icon: "income", group: "Finance" },
    { label: "Expenses", href: `${path}/expenses${query}`, icon: "expense", group: "Finance" },
    { label: "Amount settings", href: `${path}/amount-settings${query}`, icon: "amounts", group: "Finance" },
    { label: "Events & support", href: `/workspace/${encodeURIComponent(tenantId)}/edir/benefits${query}`, icon: "support", group: "Operations" },
    { label: "Rules & Regulations", href: `${path}/rules-settings${query}`, icon: "settings", group: "Governance" },
    { label: "Meetings & decisions", href: `/workspace/${encodeURIComponent(tenantId)}/edir/governance${query}`, icon: "calendar", group: "Governance" },
  ];
}
