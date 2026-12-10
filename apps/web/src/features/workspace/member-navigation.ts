import { productPath } from "../../lib/workspace";
import { equbPath } from "../equb/presentation";
import type { NavigationItem } from "../shell/navigation";

export function memberNavigation(tenantId: string, product: "EDIR" | "EQUB", workspaceId?: string, cycleId?: string, viewingFinishedCycle = false): NavigationItem[] {
  // EQUB members use the same cycle-scoped views as officers (read-only, limited to their position).
  if (product === "EQUB") {
    // Overview is the member's own landing, scoped to the cycle in context so every tab
    // (Overview, Collections, Draw) follows the same selected cycle; the rest reuse the
    // officer cycle views.
    const items: NavigationItem[] = [
      { label: "Overview", href: equbPath(tenantId, "overview", workspaceId, cycleId), icon: "dashboard", group: "Operations" },
    ];
    if (cycleId) {
      items.push({ label: "Collections", amLabel: "ክፍያ ማስረከብ", href: equbPath(tenantId, "savings", workspaceId, cycleId), icon: "payments", group: "Operations" });
      items.push({ label: "Draw", href: equbPath(tenantId, "draw", workspaceId, cycleId), icon: "calendar", group: "Operations" });
      items.push({ label: "Bylaws", href: equbPath(tenantId, "rules", workspaceId, cycleId), icon: "book", group: "Operations" });
    }
    // Finished EQUB sits last, like the officer menu. The "open the active EQUB" banner on that page
    // only shows when arriving from a finished cycle, so carry the marker through, and keep the
    // finished cycle in view out of the history cards.
    items.push({ label: "Finished EQUB", href: equbPath(tenantId, "cycles", workspaceId, undefined, viewingFinishedCycle ? "finished" : undefined, viewingFinishedCycle ? cycleId : undefined), icon: "calendar", group: "Operations" });
    return items;
  }
  const items: NavigationItem[] = [{ label: "My overview", href: productPath(tenantId, product), icon: "dashboard" }];
  if (product === "EDIR") items.push({ label: "My family", href: `/workspace/${encodeURIComponent(tenantId)}/edir/family`, icon: "users", group: "Operations" });
  if (product === "EDIR") items.push({ label: "My Contributions", href: `/workspace/${encodeURIComponent(tenantId)}/edir/contributions`, icon: "contribution", group: "Operations" });
  if (product === "EDIR") items.push({ label: "My Penalty Fee", href: `/workspace/${encodeURIComponent(tenantId)}/edir/obligations`, icon: "payments", group: "Operations" });
  if (product === "EDIR") items.push({ label: "Duty Rotation", href: `/workspace/${encodeURIComponent(tenantId)}/edir/activities-assigned-to-me`, icon: "rotation", group: "Operations" });
  if (product === "EDIR") items.push({ label: "My events & support", href: `/workspace/${encodeURIComponent(tenantId)}/edir/benefits`, icon: "people", group: "Operations" });
  if (product === "EDIR") items.push({ label: "Bylaws", href: `/workspace/${encodeURIComponent(tenantId)}/edir/rules`, icon: "book", group: "Governance" });
  if (product === "EDIR") items.push({ label: "Meetings & decisions", href: `/workspace/${encodeURIComponent(tenantId)}/edir/governance`, icon: "calendar", group: "Governance" });
  return items;
}
