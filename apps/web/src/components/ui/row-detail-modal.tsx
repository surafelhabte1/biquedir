"use client";

import type { ReactNode } from "react";
import { Dialog } from "./dialog";
import { Button } from "./button";

export interface DetailField {
  label: string;
  value: ReactNode;
  span?: 1 | 2;
}

export function RowDetailModal({
  title,
  description,
  fields,
  actions,
  children,
  onClose,
}: {
  title: string;
  description?: string;
  fields?: DetailField[];
  actions?: ReactNode;
  children?: ReactNode;
  onClose: () => void;
}) {
  return (
    <Dialog title={title} description={description} placement="right" onClose={onClose}>
      {fields && fields.length > 0 && (
        <dl className="ui-config-grid">
          {fields.map((field, idx) => (
            <div key={idx} style={field.span === 2 ? { gridColumn: "1 / -1" } : undefined}>
              <dt>{field.label}</dt>
              <dd>{field.value ?? "—"}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
      <div className="ui-dialog-footer" style={{ marginTop: "1.5rem" }}>
        {actions}
        <Button type="button" variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Dialog>
  );
}

