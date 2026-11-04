export interface NavigationItem {
  label: string;
  href: string;
  icon: "dashboard" | "people" | "book" | "calendar" | "users" | "settings";
  group?: string;
  profileOnly?: boolean;
}
