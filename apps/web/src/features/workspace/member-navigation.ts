import { productPath } from "../../lib/workspace";
import type { NavigationItem } from "../shell/navigation";

export function memberNavigation(tenantId: string, product: "EDIR" | "EQUB"): NavigationItem[] {
  const items: NavigationItem[] = [{ label: "My overview", href: productPath(tenantId, product), icon: "dashboard" }];
  if (product === "EQUB") items.push({ label: "My Savings", href: `/workspace/${encodeURIComponent(tenantId)}/equb/my-savings`, icon: "payments" });
  if (product === "EDIR") items.push({ label: "My family", href: `/workspace/${encodeURIComponent(tenantId)}/edir/family`, icon: "users" });
  if (product === "EDIR") items.push({ label: "My Contributions", href: `/workspace/${encodeURIComponent(tenantId)}/edir/contributions`, icon: "calendar" });
  if (product === "EDIR") items.push({ label: "My Obligations", href: `/workspace/${encodeURIComponent(tenantId)}/edir/obligations`, icon: "payments" });
  if (product === "EDIR") items.push({ label: "Rules & Settings", href: `/workspace/${encodeURIComponent(tenantId)}/edir/rules-settings`, icon: "settings" });
  if (product === "EDIR") items.push({ label: "Meetings & governance", href: `/workspace/${encodeURIComponent(tenantId)}/edir/governance`, icon: "calendar" });
  return items;
}
