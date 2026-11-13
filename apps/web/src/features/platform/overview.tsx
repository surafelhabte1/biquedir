import { SectionCard } from "../../components/ui";
import { DemoActivityFeed, DemoBadge, DemoBars, DemoMetric } from "../dashboard/demo-widgets";

const tenants = [
  { name: "Abay Community Association", code: "ABA-0148", products: "EDIR  -  EQUB", plan: "Growth", status: "Active", tone: "success" as const },
  { name: "Selam Mutual Society", code: "SMS-0137", products: "EDIR", plan: "Standard", status: "Active", tone: "success" as const },
  { name: "Hidar Equb Cooperative", code: "HEC-0162", products: "EQUB", plan: "Standard", status: "Review", tone: "warning" as const },
  { name: "Unity Neighborhood Group", code: "UNG-0164", products: "EDIR  -  EQUB", plan: "Growth", status: "Onboarding", tone: "neutral" as const },
];

export function PlatformOverview() {
  return (
    <div className="ui-workflow demo-dashboard">
      <div className="demo-metrics-grid">
        <DemoMetric label="Active tenants" value="248" change="+8.2%" note="Compared with last month" tone="blue" icon="▣" />
        <DemoMetric label="EDIR enabled" value="184" change="+12" note="Across active organizations" tone="green" icon="◉" />
        <DemoMetric label="EQUB enabled" value="161" change="+9" note="Across active organizations" tone="violet" icon="◌" />
        <DemoMetric label="Onboarding queue" value="12" note="4 awaiting approval" tone="amber" icon="◷" />
      </div>

      <div className="demo-dashboard-grid">
        <SectionCard title="Tenant growth" description="Active tenants over the last six months.">
          <DemoBars title="Tenant growth" items={[{ label: "May", value: 154, display: "154" }, { label: "Jun", value: 172, display: "172" }, { label: "Jul", value: 188, display: "188" }, { label: "Aug", value: 207, display: "207" }, { label: "Sep", value: 226, display: "226" }, { label: "Oct", value: 248, display: "248" }]} />
          <div className="demo-chart-legend"><span><i className="demo-legend-dot" />Active tenants</span><span>+61 this period</span></div>
        </SectionCard>
        <SectionCard title="Service health" description="Provider and platform connection status.">
          <ul className="demo-service-list">
            <li><span className="demo-service-mark">SMS</span><span><strong>SMS delivery</strong><small>Primary provider  -  99.8% delivery</small></span><DemoBadge tone="success">Operational</DemoBadge></li>
            <li><span className="demo-service-mark">PAY</span><span><strong>Payment references</strong><small>Reconciliation gateway  -  99.9% uptime</small></span><DemoBadge tone="success">Operational</DemoBadge></li>
            <li><span className="demo-service-mark">PUSH</span><span><strong>Push notifications</strong><small>2 queues need attention</small></span><DemoBadge tone="warning">Degraded</DemoBadge></li>
          </ul>
        </SectionCard>
        <SectionCard title="Tenant directory" description="Recently active organizations and their enabled products.">
          <div className="demo-table-wrap"><table className="demo-table"><thead><tr><th>Organization</th><th>Products</th><th>Package</th><th>Status</th></tr></thead><tbody>{tenants.map((tenant) => <tr key={tenant.code}><td><strong>{tenant.name}</strong><small>{tenant.code}</small></td><td>{tenant.products}</td><td>{tenant.plan}</td><td><DemoBadge tone={tenant.tone}>{tenant.status}</DemoBadge></td></tr>)}</tbody></table></div>
        </SectionCard>
        <SectionCard title="Needs attention" description="Items requiring platform operations review.">
          <ul className="demo-attention-list">
            <li><span className="demo-attention-count demo-attention-count--amber">4</span><span><strong>Tenant approvals</strong><small>Onboarding requests awaiting review</small></span><span className="demo-row-arrow">›</span></li>
            <li><span className="demo-attention-count demo-attention-count--red">2</span><span><strong>Provider incidents</strong><small>Notification queues reporting delays</small></span><span className="demo-row-arrow">›</span></li>
            <li><span className="demo-attention-count demo-attention-count--blue">16</span><span><strong>Support cases</strong><small>3 cases marked high priority</small></span><span className="demo-row-arrow">›</span></li>
            <li><span className="demo-attention-count demo-attention-count--violet">7</span><span><strong>Entitlements</strong><small>Packages approaching renewal</small></span><span className="demo-row-arrow">›</span></li>
          </ul>
        </SectionCard>
      </div>
      <SectionCard title="Recent platform activity" description="Latest administrative and audit events.">
        <DemoActivityFeed items={[
          { title: "Tenant approved", detail: "Mekdes Community Equb  -  EDIR and EQUB enabled", time: "12 min ago", tone: "green" },
          { title: "Package updated", detail: "Growth package  -  entitlements revised by Platform Admin", time: "48 min ago", tone: "violet" },
          { title: "Support access expired", detail: "Case SUP-2408  -  temporary tenant access closed", time: "2 hours ago", tone: "amber" },
          { title: "Provider status changed", detail: "Push notifications  -  delivery delay detected", time: "3 hours ago", tone: "blue" },
        ]} />
      </SectionCard>
    </div>
  );
}
