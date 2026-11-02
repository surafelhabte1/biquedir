import type { ReactNode } from "react";

export function DemoMetric({ label, value, change, note, icon, tone = "blue" }: {
  label: string; value: string; change?: string; note?: string; icon: ReactNode; tone?: "blue" | "green" | "amber" | "violet";
}) {
  return (
    <article className={`demo-metric demo-metric--${tone}`}>
      <div className="demo-metric-top"><span>{label}</span><span className="demo-metric-icon" aria-hidden="true">{icon}</span></div>
      <div className="demo-metric-value-row"><strong>{value}</strong>{change && <span className="demo-metric-change">{change}</span>}</div>
      {note && <p>{note}</p>}
    </article>
  );
}

export function DemoBars({ title, items }: { title: string; items: { label: string; value: number; display: string }[] }) {
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <div className="demo-bars" role="img" aria-label={`${title}: ${items.map((item) => `${item.label} ${item.display}`).join(", ")}`}>
      {items.map((item) => (
        <div className="demo-bar-column" key={item.label}>
          <span className="demo-bar-value">{item.display}</span>
          <div className="demo-bar-track"><span style={{ height: `${Math.max(8, item.value / max * 100)}%` }} /></div>
          <span className="demo-bar-label">{item.label}</span>
        </div>
      ))}
    </div>
  );
}

export function DemoActivityFeed({ items }: { items: { title: string; detail: string; time: string; tone?: "blue" | "green" | "amber" | "violet" }[] }) {
  return (
    <ol className="demo-activity-list">
      {items.map((item) => (
        <li key={`${item.title}-${item.time}`}>
          <span className={`demo-activity-icon demo-activity-icon--${item.tone ?? "blue"}`} aria-hidden="true" />
          <div><strong>{item.title}</strong><span>{item.detail}</span></div>
          <time>{item.time}</time>
        </li>
      ))}
    </ol>
  );
}

export function DemoBadge({ children, tone = "neutral" }: { children: ReactNode; tone?: "success" | "warning" | "neutral" | "danger" }) {
  return <span className={`demo-badge demo-badge--${tone}`}>{children}</span>;
}
