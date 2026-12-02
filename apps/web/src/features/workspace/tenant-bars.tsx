// Single-series magnitude comparison across tenants: one hue, direct value labels,
// 4px rounded data-ends. The title names the measure, so no legend is needed.
export function TenantBars({ title, data, format }: {
  title: string;
  data: { id: string; label: string; value: number; display: string }[];
  format?: string;
}) {
  const max = Math.max(1, ...data.map(d => d.value));
  return (
    <section className="tenant-bars" data-slot="chart" aria-label={title}>
      <h3 className="tenant-bars-title">{title}{format ? <span className="ui-muted"> ({format})</span> : null}</h3>
      <ul className="tenant-bars-list">
        {data.map(item => (
          <li key={item.id} className="tenant-bar-row">
            <span className="tenant-bar-label" title={item.label}>{item.label}</span>
            <span className="tenant-bar-track">
              <span className="tenant-bar-fill" style={{ width: `${Math.round((item.value / max) * 100)}%` }} aria-hidden="true" />
            </span>
            <span className="tenant-bar-value">{item.display}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
