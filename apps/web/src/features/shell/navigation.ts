export interface NavigationItem {
  label: string;
  href: string;
  icon: "dashboard" | "people" | "book" | "calendar" | "payments" | "users" | "settings";
  group?: string;
  profileOnly?: boolean;
}
