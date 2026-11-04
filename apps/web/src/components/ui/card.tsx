import type { ReactNode } from "react";

export function SectionCard({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="ui-card" data-slot="card">
      <div className="ui-section-header">
        <div><h2>{title}</h2>{description && <p className="ui-muted">{description}</p>}</div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function SummaryMetric({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return <div className="ui-metric" data-slot="metric"><span className="ui-muted">{label}</span><strong>{value}</strong>{hint && <span className="ui-help">{hint}</span>}</div>;
}
