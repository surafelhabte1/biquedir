import type { ReactNode } from "react";

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ui-empty" data-slot="empty-state">
      <span className="ui-empty-mark" aria-hidden="true">◇</span>
      <h2>{title}</h2>
      {children ? <p className="ui-muted">{children}</p> : null}
      {action}
    </div>
  );
}
