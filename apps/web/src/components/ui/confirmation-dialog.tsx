"use client";

import type { ReactNode } from "react";
import { Button, type ButtonVariant } from "./button";
import { Dialog } from "./dialog";

export function ConfirmationDialog({
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  confirmVariant = "primary",
  busy = false,
  onCancel,
  onConfirm,
  children,
}: {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: ButtonVariant;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  return <Dialog title={title} description={description} busy={busy} onClose={onCancel}>
    {children}
    <div className="ui-dialog-footer">
      <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>{cancelLabel}</Button>
      <Button type="button" variant={confirmVariant} disabled={busy} onClick={onConfirm}>{busy ? "Saving…" : confirmLabel}</Button>
    </div>
  </Dialog>;
}
