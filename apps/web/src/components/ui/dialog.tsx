"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./button";
import { useT } from "../../i18n/client";
export function Dialog({
  title,
  description,
  placement = "center",
  size = "default",
  className,
  busy,
  closeIcon = false,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  placement?: "center" | "right";
  size?: "default" | "wide";
  className?: string;
  busy?: boolean;
  closeIcon?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = ref.current!;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      data-slot="dialog"
      className={`ui-dialog ${placement === "right" ? "ui-dialog--right" : ""} ${size === "wide" ? "ui-dialog--wide" : ""} ${className ?? ""}`.trim()}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div className="ui-dialog-header" data-slot="dialog-header">
        <div>
          <h2 id={titleId}>{title}</h2>
          {description && (
            <p id={descriptionId} className="ui-muted">
              {description}
            </p>
          )}
        </div>
        <Button
          variant="ghost"
          className={closeIcon ? "ui-dialog-close-icon" : undefined}
          onClick={onClose}
          disabled={busy}
          aria-label={t("Close dialog")}
          title={t("Close")}
        >
          {closeIcon ? (
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          ) : (
            "Close"
          )}
        </Button>
      </div>
      <div className="ui-dialog-body" data-slot="dialog-content">
        {children}
      </div>
    </dialog>
  );
}
