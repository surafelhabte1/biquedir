"use client";

import { useEffect } from "react";
import { installHistoryRefresh } from "../../lib/history-refresh";

export function HistoryRefresh() {
  useEffect(() => installHistoryRefresh(window, document.documentElement), []);
  return null;
}
