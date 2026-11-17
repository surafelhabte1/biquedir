import type { ReactNode } from "react";
import { Button } from "./button";
import { Toast } from "./toast";

export function Notice({
  tone = "info",
  children,
  onDismiss,
}: {
  tone?: "success" | "error" | "info";
  children: ReactNode;
  onDismiss?: () => void;
}) {
  if (tone === "success" || tone === "error") {
    return <Toast key={`${tone}:${typeof children === "string" ? children : "message"}`} tone={tone} onDismiss={onDismiss}>{children}</Toast>;
  }

  return (
    <div data-slot="alert" className={`ui-notice ui-notice--${tone}`} role="status">
      <div>{children}</div>
      {onDismiss && <Button variant="ghost" aria-label="Dismiss notification" onClick={onDismiss}>Dismiss</Button>}
    </div>
  );
}
