"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Browsers that cannot put an element in the top layer fall back to z-index. */
const supportsPopover = () =>
  typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype;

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
  const boxRef = useRef<HTMLDivElement>(null);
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

  /*
   * A modal dialog paints in the top layer, above everything positioned by
   * z-index. A confirmation raised while a dialog is open was therefore drawn
   * behind the backdrop and never seen. Showing the toast as a popover puts it
   * in the top layer too, so it appears over the dialog that caused it.
   */
  useEffect(() => {
    if (!visible) return;
    const box = boxRef.current;
    if (!box || !supportsPopover()) return;
    try {
      box.showPopover();
    } catch {
      // Already shown, or the browser refused; the fallback styling still applies.
    }
    return () => {
      try {
        box.hidePopover();
      } catch {
        // Already hidden.
      }
    };
  }, [visible, message]);

  if (!visible) return null;

  function dismiss() {
    dismissRef.current?.();
    setVisible(false);
  }

  return (
    <div
      ref={boxRef}
      popover="manual"
      className={`ui-toast ui-toast--${tone}`}
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
    >
      <span className="ui-toast__indicator" aria-hidden="true">{tone === "error" ? "!" : "✓"}</span>
      <div className="ui-toast__message">{message ?? children}</div>
      <button type="button" className="ui-toast__dismiss" aria-label="Dismiss notification" onClick={dismiss}>
        ×
      </button>
    </div>
  );
}
