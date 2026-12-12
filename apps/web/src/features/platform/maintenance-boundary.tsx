"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useT } from "../../i18n/client";

type MaintenanceState = {
  enabled: boolean;
  scheduledAt: string | null;
  enabledAt: string | null;
  durationMinutes: number | null;
  endsAt: string | null;
  reason: string | null;
  channels: string[];
};

function formatDate(value: string | null, locale: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function MaintenanceBoundary() {
  const t = useT();
  const pathname = usePathname();
  const [state, setState] = useState<MaintenanceState | null>(null);
  const [operator, setOperator] = useState(false);
  const [serverScreenVisible, setServerScreenVisible] = useState(false);

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const refresh = async () => {
      try {
        const response = await fetch("/api/maintenance/status", { cache: "no-store", credentials: "same-origin" });
        if (!response.ok) return;
        const next = await response.json() as MaintenanceState;
        if (disposed) return;
        const serverScreen = document.querySelector("[data-maintenance-server-screen]");
        if (serverScreen && !next.enabled) {
          window.location.reload();
          return;
        }
        if (serverScreen && next.enabled) {
          setServerScreenVisible(true);
          setState(next);
          return;
        }
        setState(next);
        if (next.enabled) {
          const adminResponse = await fetch("/api/platform/maintenance/admin-status", { cache: "no-store", credentials: "same-origin" });
          if (!disposed) setOperator(adminResponse.ok);
        } else {
          setOperator(false);
        }
      } catch {
        // The API lock itself returns maintenance details to API callers. This
        // polling path is deliberately quiet during transient network failures.
      }
    };
    void refresh();
    timer = setInterval(() => void refresh(), 15_000);
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => { setServerScreenVisible(false); }, [pathname]);

  if (!state || operator || serverScreenVisible) return null;
  const authenticationPage = ["/login", "/register", "/forgot-password", "/reset-password"].some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (!state.enabled && state.scheduledAt && state.channels.includes("IN_APP")) {
    return <aside className="maintenance-scheduled-banner" role="status">
      <strong>{t("Scheduled maintenance")}</strong>
      <span>{t("BIQUEDIR maintenance is planned for {date}.", { date: formatDate(state.scheduledAt, t.locale) })}</span>
    </aside>;
  }
  if (!state.enabled || authenticationPage) return null;

  return <div className="maintenance-lock" role="alertdialog" aria-modal="true" aria-labelledby="maintenance-title">
    <section className="maintenance-lock__card">
      <div className="maintenance-lock__mark" aria-hidden="true">B</div>
      <p className="maintenance-lock__eyebrow">BIQUEDIR</p>
      <h1 id="maintenance-title">{t("System maintenance")}</h1>
      <p className="maintenance-lock__lead">{t("BIQUEDIR is temporarily unavailable while we make system improvements.")}</p>
      {state.reason && <p className="maintenance-lock__reason">{state.reason}</p>}
      {state.endsAt && <p className="maintenance-lock__time">{t("Expected to finish: {date}", { date: formatDate(state.endsAt, t.locale) })}</p>}
    </section>
  </div>;
}
