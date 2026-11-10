"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function Toast({
  message,
  onDismiss,
  tone = "success",
  children,
}: {
  message?: string;
  onDismiss?: () => void;
  tone?: "success" | "error";
  children?: ReactNode;
}) {
  const [visible, setVisible] = useState(true);
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  useEffect(() => {
    setVisible(true);
    const timeout = window.setTimeout(() => {
      dismissRef.current?.();
      setVisible(false);
    }, 4500);
    return () => window.clearTimeout(timeout);
  }, [message]);

  if (!visible) return null;

  return (
    <div className={`ui-toast ui-toast--${tone}`} role={tone === "error" ? "alert" : "status"} aria-live={tone === "error" ? "assertive" : "polite"}>
      <span className="ui-toast__indicator" aria-hidden="true">{tone === "error" ? "!" : "✓"}</span>
      <div className="ui-toast__message">{message ?? children}</div>
      <button type="button" className="ui-toast__dismiss" aria-label="Dismiss notification" onClick={() => { dismissRef.current?.(); setVisible(false); }}>
        ×
      </button>
    </div>
  );
}
