import type { NavigationItem } from "../shell/navigation";

export const platformNavigation: NavigationItem[] = [
  { label: "Overview", href: "/platform", icon: "dashboard" },
  { label: "Manage EDIR", href: "/platform/edir", icon: "book" },
  { label: "Manage EQUB", href: "/platform/equb", icon: "calendar" },
  { label: "Subscription plans", href: "/platform/plans", icon: "payments" },
  { label: "Backup and recovery", href: "/platform/backups", icon: "history" },
  { label: "System maintenance", href: "/platform/maintenance", icon: "settings" },
  { label: "Notification templates", href: "/platform/notification-templates", icon: "book" },
  { label: "Support access", href: "/platform/support-access", icon: "support" },
  { label: "Audit log", href: "/platform/audit-log", icon: "book" },
];
