import { equbPath } from "./presentation";
import type { NavigationItem } from "../shell/navigation";

export function equbNavigation(tenantId: string, workspaceId?: string, cycleId?: string): NavigationItem[] {
  const settings: NavigationItem = {
    label: "Tenant settings",
    href: `/workspace/${encodeURIComponent(tenantId)}/equb/settings`,
    icon: "settings",
    group: "Administration",
    profileOnly: true,
  };

  // With a cycle open, the sidebar is scoped to that cycle's operations and setup.
  if (cycleId) {
    const link = (view: Parameters<typeof equbPath>[1], label: string, icon: NavigationItem["icon"], group?: string): NavigationItem =>
      ({ label, href: equbPath(tenantId, view, workspaceId, cycleId), icon, group });
    return [
      link("cycles", "Overview", "dashboard", "Operations"),
      link("contributions", "Contribution", "contribution", "Operations"),
      link("payouts", "Payouts", "payout", "Operations"),
      link("expenses", "Expenses", "expense", "Operations"),
      link("configuration", "Configuration", "settings", "Setup"),
      link("participants", "Participants", "people", "Setup"),
      settings,
    ];
  }

  // Fallback (no cycle selected): the EQUB sidebar is normally hidden here.
  return [
    { label: "Overview", href: equbPath(tenantId, "overview", workspaceId), icon: "dashboard" },
    { label: "Cycles", href: equbPath(tenantId, "cycles", workspaceId), icon: "calendar", group: "Operations" },
    settings,
  ];
}
