import type { ReactNode } from "react";

export function SectionCard({
  title,
  actions,
  children,
}: {
  title?: string;
  /** @deprecated kept for back-compat; ignored at render time. */
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="ui-card" data-slot="card">
      {(title || actions) && (
        <div className="ui-section-header">
          {title && <h2>{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function SummaryMetric({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: "blue" | "green" | "amber" | "violet" }) {
  return <div className={`ui-metric${tone ? ` ui-metric--${tone}` : ""}`} data-slot="metric"><span className="ui-muted">{label}</span><strong>{value}</strong>{hint && <span className="ui-help">{hint}</span>}</div>;
}
