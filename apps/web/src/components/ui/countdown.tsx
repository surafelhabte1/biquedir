"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "../../i18n/client";

/**
 * A live days/hours/minutes/seconds countdown to `target`. It renders only after mount
 * (the server and browser clocks differ, so server HTML would not match), and refreshes
 * the page once the time is up so the next state (expired, read-only) is shown.
 */
export function Countdown({ target, label, tone = "danger", className = "" }: { target: string; label: string; tone?: "danger" | "warning"; className?: string }) {
  const t = useT();
  const router = useRouter();
  const end = Date.parse(target);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const remaining = now === null || Number.isNaN(end) ? null : Math.max(0, end - now);
  // Refresh once, only when the time runs out while the page is open, never in a loop.
  const wasRunning = useRef(false);
  useEffect(() => {
    if (remaining === null) return;
    if (remaining > 0) wasRunning.current = true;
    else if (wasRunning.current) {
      wasRunning.current = false;
      router.refresh();
    }
  }, [remaining, router]);

  const units = [t("Days"), t("Hours"), t("Minutes"), t("Seconds")];
  // Short labels for the compact timer; the full words are read out through aria-label.
  const shortUnits = [t("days"), t("hrs"), t("min"), t("sec")];
  const totalSeconds = remaining === null ? null : Math.floor(remaining / 1000);
  const values = totalSeconds === null ? null : [
    Math.floor(totalSeconds / 86_400),
    Math.floor((totalSeconds % 86_400) / 3600),
    Math.floor((totalSeconds % 3600) / 60),
    totalSeconds % 60,
  ];
  // The last hour is shown as urgent.
  const urgent = totalSeconds !== null && totalSeconds < 3600;
  const spoken = values ? values.map((value, index) => `${value} ${units[index]}`).join(", ") : "";
  return (
    <div className={`ui-countdown ui-countdown--${tone}${urgent ? " is-urgent" : ""} ${className}`} role="timer" aria-label={values ? `${label}: ${spoken}` : label}>
      <span className="ui-countdown-caption" aria-hidden="true">{label}</span>
      <span className="ui-countdown-parts" aria-hidden="true">
        {units.map((unit, index) => (
          <span key={unit} className="ui-countdown-group">
            {index > 0 && <span className="ui-countdown-sep">:</span>}
            <span className="ui-countdown-part">
              {/* Before the browser clock is read, placeholders keep the banner from jumping. */}
              <strong>{values ? String(values[index]).padStart(2, "0") : "--"}</strong>
              <small>{shortUnits[index]}</small>
            </span>
          </span>
        ))}
      </span>
    </div>
  );
}
