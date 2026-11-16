import { productPath } from "../../lib/workspace";
import { equbPath } from "../equb/presentation";
import type { NavigationItem } from "../shell/navigation";

export function memberNavigation(tenantId: string, product: "EDIR" | "EQUB", workspaceId?: string, cycleId?: string): NavigationItem[] {
  const items: NavigationItem[] = [];
  if (product === "EQUB") {
    items.push({ label: "Savings", href: equbPath(tenantId, "savings", workspaceId, cycleId), icon: "payments" });
    items.push({ label: "Draw", href: equbPath(tenantId, "draw", workspaceId, cycleId), icon: "calendar" });
    items.push({ label: "Bylaws", href: equbPath(tenantId, "rules", workspaceId), icon: "book" });
  }
  if (product === "EDIR") {
    items.push({ label: "My family", href: `/workspace/${encodeURIComponent(tenantId)}/edir/family`, icon: "users", group: "Operations" });
    items.push({ label: "My Contributions", href: `/workspace/${encodeURIComponent(tenantId)}/edir/contributions`, icon: "contribution", group: "Operations" });
    items.push({ label: "My Obligations", href: `/workspace/${encodeURIComponent(tenantId)}/edir/obligations`, icon: "payments", group: "Operations" });
    items.push({ label: "My events & support", href: `/workspace/${encodeURIComponent(tenantId)}/edir/benefits`, icon: "people", group: "Operations" });
    items.push({ label: "Bylaws", href: `/workspace/${encodeURIComponent(tenantId)}/edir/rules`, icon: "book", group: "Governance" });
    items.push({ label: "Meetings & decisions", href: `/workspace/${encodeURIComponent(tenantId)}/edir/governance`, icon: "calendar", group: "Governance" });
  }
  return items;
}
