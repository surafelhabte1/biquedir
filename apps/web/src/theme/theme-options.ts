/**
 * Colour themes the user can pick from the header.
 *
 * The choice is kept in two cookies so the server can put it on <html> as
 * data-primary / data-sidebar before the first paint (no flash of the default
 * colours). The colour values themselves live in app/theme.css.
 */
export const PRIMARY_THEME_COOKIE = "biquedir-primary";
export const SIDEBAR_THEME_COOKIE = "biquedir-sidebar";
/** Fired on window after a change, for parts that paint colours themselves (the draw wheel). */
export const THEME_CHANGE_EVENT = "biquedir-theme-change";

export const PRIMARY_THEMES = [
  { id: "teal", label: "Teal", swatch: "#087EA4" },
  { id: "ocean", label: "Ocean", swatch: "#1D64D8" },
  { id: "indigo", label: "Indigo", swatch: "#4F46E5" },
  { id: "emerald", label: "Emerald", swatch: "#0F8A5F" },
  { id: "plum", label: "Plum", swatch: "#8B3FB8" },
  { id: "crimson", label: "Crimson", swatch: "#C2334D" },
] as const;

export const SIDEBAR_THEMES = [
  { id: "midnight", label: "Midnight", swatch: "#0A3043" },
  { id: "navy", label: "Navy", swatch: "#14254A" },
  { id: "charcoal", label: "Charcoal", swatch: "#22262D" },
  { id: "forest", label: "Forest", swatch: "#103426" },
  { id: "aubergine", label: "Aubergine", swatch: "#311A3C" },
  { id: "tinted", label: "Match primary", swatch: "" },
  { id: "light", label: "Light", swatch: "#FFFFFF" },
] as const;

export type PrimaryTheme = typeof PRIMARY_THEMES[number]["id"];
export type SidebarTheme = typeof SIDEBAR_THEMES[number]["id"];

export const DEFAULT_PRIMARY_THEME: PrimaryTheme = "teal";
export const DEFAULT_SIDEBAR_THEME: SidebarTheme = "midnight";

export function toPrimaryTheme(value: string | undefined): PrimaryTheme {
  return PRIMARY_THEMES.find(theme => theme.id === value)?.id ?? DEFAULT_PRIMARY_THEME;
}

export function toSidebarTheme(value: string | undefined): SidebarTheme {
  return SIDEBAR_THEMES.find(theme => theme.id === value)?.id ?? DEFAULT_SIDEBAR_THEME;
}
