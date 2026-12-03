import type { ReactNode } from "react";
import { T } from "../../i18n/t";

export function SectionCard({
  title,
  actions,
  children,
  className,
}: {
  title?: string;
  /** @deprecated kept for back-compat; ignored at render time. */
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className ? `ui-card ${className}` : "ui-card"} data-slot="card">
      {(title || actions) && (
        <div className="ui-section-header">
          {title && <h2><T text={title} /></h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function SummaryMetric({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: "blue" | "green" | "amber" | "violet" }) {
  return <div className={`ui-metric${tone ? ` ui-metric--${tone}` : ""}`} data-slot="metric"><span className="ui-muted"><T text={label} /></span><strong>{value}</strong>{hint && <span className="ui-help"><T text={hint} /></span>}</div>;
}
