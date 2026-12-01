/**
 * Chart colours live in a plain (non-client) module so server components can read
 * them. Importing a value from a "use client" file in a server component yields a
 * client reference, not the value, which left every bar colour undefined.
 */
/** Fixed categorical order, validated for colour-vision deficiency (adjacent pairs). */
export const CHART_COLORS = {
  blue: "#257de0",
  orange: "#f47230",
  aqua: "#00b894",
  yellow: "#f2a600",
  magenta: "#ee7fac",
  green: "#008a17",
  violet: "#6a4ce2",
  red: "#ec4647",
  /** Neutral for "remaining / not yet" parts of a whole. */
  muted: "#c9d3dc",
} as const;
