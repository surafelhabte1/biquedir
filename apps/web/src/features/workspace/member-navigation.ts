import { productPath } from "../../lib/workspace";
import { equbPath } from "../equb/presentation";
import type { NavigationItem } from "../shell/navigation";

export function memberNavigation(tenantId: string, product: "EDIR" | "EQUB", workspaceId?: string, cycleId?: string): NavigationItem[] {
  const items: NavigationItem[] = [{ label: "My overview", href: productPath(tenantId, product), icon: "dashboard" }];
  if (product === "EQUB") items.push({ label: "My Savings", href: `/workspace/${encodeURIComponent(tenantId)}/equb/my-savings`, icon: "payments" });
  // Members watch the live draw (read-only) on the cycle's draw view.
  if (product === "EQUB" && cycleId) items.push({ label: "Draw", href: equbPath(tenantId, "draw", workspaceId, cycleId), icon: "calendar" });
  if (product === "EDIR") items.push({ label: "My family", href: `/workspace/${encodeURIComponent(tenantId)}/edir/family`, icon: "users", group: "Operations" });
  if (product === "EDIR") items.push({ label: "My Contributions", href: `/workspace/${encodeURIComponent(tenantId)}/edir/contributions`, icon: "contribution", group: "Operations" });
  if (product === "EDIR") items.push({ label: "My Penalty Fee", href: `/workspace/${encodeURIComponent(tenantId)}/edir/obligations`, icon: "payments", group: "Operations" });
  if (product === "EDIR") items.push({ label: "Duty Rotation", href: `/workspace/${encodeURIComponent(tenantId)}/edir/activities-assigned-to-me`, icon: "calendar", group: "Operations" });
  if (product === "EDIR") items.push({ label: "My events & support", href: `/workspace/${encodeURIComponent(tenantId)}/edir/benefits`, icon: "people", group: "Operations" });
  if (product === "EDIR") items.push({ label: "Bylaws", href: `/workspace/${encodeURIComponent(tenantId)}/edir/rules`, icon: "book", group: "Governance" });
  if (product === "EDIR") items.push({ label: "Meetings & decisions", href: `/workspace/${encodeURIComponent(tenantId)}/edir/governance`, icon: "calendar", group: "Governance" });
  return items;
}
