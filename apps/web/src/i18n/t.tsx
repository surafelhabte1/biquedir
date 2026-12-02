"use client";

import { useT } from "./client";
import type { TranslateVars } from "./translate";

/**
 * Translated text that works inside both server and client components, so
 * shared UI pieces (cards, fields, badges) can translate their string props.
 */
export function T({ text, vars }: { text: string; vars?: TranslateVars }) {
  const t = useT();
  return <>{t(text, vars)}</>;
}
