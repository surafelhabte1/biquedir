export interface NavigationItem {
  label: string;
  href: string;
  icon: "dashboard" | "people" | "book" | "calendar" | "users" | "settings" | "contribution" | "payout" | "expense" | "income";
  group?: string;
  profileOnly?: boolean;
}
