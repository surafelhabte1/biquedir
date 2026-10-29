"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "./index";
export function Dialog({
  title,
  description,
  busy,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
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
      className="ui-dialog"
      aria-labelledby="workflow-title"
      aria-describedby={description ? "workflow-description" : undefined}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="ui-dialog-header">
        <div>
          <h2 id="workflow-title">{title}</h2>
          {description && (
            <p id="workflow-description" className="ui-muted">
              {description}
            </p>
          )}
        </div>
        <Button
          variant="ghost"
          onClick={onClose}
          disabled={busy}
          aria-label="Close dialog"
        >
          Close
        </Button>
      </div>
      <div className="ui-dialog-body">{children}</div>
    </dialog>
  );
}
