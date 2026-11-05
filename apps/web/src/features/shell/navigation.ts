export interface NavigationItem {
  label: string;
  href: string;
  icon: "dashboard" | "people" | "book" | "calendar" | "payments" | "users" | "settings" | "contribution" | "payout" | "expense";
  group?: string;
  profileOnly?: boolean;
}
