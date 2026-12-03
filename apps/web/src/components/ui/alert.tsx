import type { ReactNode } from "react";
import { Button } from "./button";
import { Toast } from "./toast";
import { T } from "../../i18n/t";

export function Notice({
  tone = "info",
  children,
  onDismiss,
}: {
  tone?: "success" | "error" | "info";
  children: ReactNode;
  onDismiss?: () => void;
}) {
  const content = typeof children === "string" ? <T text={children} /> : children;
  if (tone === "success" || tone === "error") {
    return <Toast key={`${tone}:${typeof children === "string" ? children : "message"}`} tone={tone} onDismiss={onDismiss}>{content}</Toast>;
  }

  return (
    <div data-slot="alert" className={`ui-notice ui-notice--${tone}`} role="status">
      <div>{content}</div>
      {onDismiss && <Button variant="ghost" onClick={onDismiss}>Dismiss</Button>}
    </div>
  );
}
