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
      link("savings", "Collections", "payments", "Operations"),
      link("draw", "Draw", "calendar", "Operations"),
      link("payouts", "Payout", "payout", "Operations"),
      link("income", "Income", "income", "Operations"),
      link("expenses", "Expenses", "expense", "Operations"),
      link("configuration", "Setup", "settings", "Manage"),
      link("participants", "Members", "people", "Manage"),
      { label: "Audit log", href: `/workspace/${encodeURIComponent(tenantId)}/equb/audit-log${workspaceId ? `?equb=${encodeURIComponent(workspaceId)}` : ""}`, icon: "book", group: "Manage" },
      settings,
    ];
  }

  // Fallback (no cycle selected): the EQUB sidebar is normally hidden here.
  return [
    { label: "Overview", href: equbPath(tenantId, "overview", workspaceId), icon: "dashboard" },
    { label: "Cycles", href: equbPath(tenantId, "cycles", workspaceId), icon: "calendar", group: "Operations" },
    { label: "Audit log", href: `/workspace/${encodeURIComponent(tenantId)}/equb/audit-log${workspaceId ? `?equb=${encodeURIComponent(workspaceId)}` : ""}`, icon: "book", group: "Administration" },
    settings,
  ];
}
