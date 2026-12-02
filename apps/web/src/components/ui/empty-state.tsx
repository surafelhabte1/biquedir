import type { ReactNode } from "react";
import { T } from "../../i18n/t";

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ui-empty" data-slot="empty-state">
      <span className="ui-empty-mark" aria-hidden="true">◇</span>
      <h2><T text={title} /></h2>
      {children ? <p className="ui-muted">{typeof children === "string" ? <T text={children} /> : children}</p> : null}
      {action}
    </div>
  );
}
