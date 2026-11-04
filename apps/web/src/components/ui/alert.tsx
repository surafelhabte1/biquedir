import type { ReactNode } from "react";
import { Button } from "./button";

export function Notice({
  tone = "info",
  children,
  onDismiss,
}: {
  tone?: "success" | "error" | "info";
  children: ReactNode;
  onDismiss?: () => void;
}) {
  return (
    <div data-slot="alert" className={`ui-notice ui-notice--${tone}`} role={tone === "error" ? "alert" : "status"}>
      <div>{children}</div>
      {onDismiss && <Button variant="ghost" aria-label="Dismiss notification" onClick={onDismiss}>Dismiss</Button>}
    </div>
  );
}
