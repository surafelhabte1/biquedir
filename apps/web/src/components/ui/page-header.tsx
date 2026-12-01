import type { ReactNode } from "react";
import { T } from "../../i18n/t";

export function PageHeader({
  eyebrow,
  title,
  description,
  badge,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="ui-page-header" data-slot="page-header">
      <div>
        {eyebrow && <p className="ui-eyebrow"><T text={eyebrow} /></p>}
        <div className="ui-title-row"><h1><T text={title} /></h1>{badge}</div>
        {description && <p className="ui-muted"><T text={description} /></p>}
      </div>
      {actions && <div className="ui-actions">{actions}</div>}
    </header>
  );
}
