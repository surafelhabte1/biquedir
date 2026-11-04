"use client";
import { useEffect } from "react";

export function Toast({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  useEffect(() => {
    const timeout = window.setTimeout(onDismiss, 4500);
    return () => window.clearTimeout(timeout);
  }, [message, onDismiss]);

  return (
    <div className="ui-toast" role="status" aria-live="polite">
      <span className="ui-toast__indicator" aria-hidden="true">✓</span>
      <span>{message}</span>
      <button type="button" className="ui-toast__dismiss" aria-label="Dismiss notification" onClick={onDismiss}>
        ×
      </button>
    </div>
  );
}
