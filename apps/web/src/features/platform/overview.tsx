import type { PlatformOverviewStats } from "../../../../../packages/contracts/src/platform/platform-overview.ts";
import { Notice, SectionCard } from "../../components/ui";
import { formatDate } from "../../components/ui/format";
import { BarChart, MiniSplit } from "../../components/charts";
import { CHART_COLORS } from "../../components/charts/colors";
import { getApiOrigin } from "../../lib/api-origin";
import { DemoBadge, DemoMetric } from "../dashboard/demo-widgets";

function shortMonth(value: string) {
  const date = new Date(`${value}-01T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(date) : value;
}

async function readOverviewStats(cookie: string): Promise<PlatformOverviewStats | null> {
  try {
    const response = await fetch(`${getApiOrigin()}/api/platform/overview`, { headers: { cookie }, cache: "no-store" });
    if (!response.ok) return null;
    return await response.json() as PlatformOverviewStats;
  } catch {
    return null;
  }
}

const statusTone = (status: string) => status === "ACTIVE" ? "success" as const : status === "SUSPENDED" ? "danger" as const : "neutral" as const;
const statusLabel = (status: string) => status.charAt(0) + status.slice(1).toLowerCase();

export async function PlatformOverview({ cookie }: { cookie: string }) {
  const stats = await readOverviewStats(cookie);
  if (!stats) return <div className="ui-workflow demo-dashboard"><Notice tone="error">The platform overview could not be loaded. Restart the API server and refresh this page.</Notice></div>;

  const { tenants, workspaces, pendingRegistrations, edirSubscriptions, monthlyNewWorkspaces, recentWorkspaces } = stats;
  const newThisPeriod = monthlyNewWorkspaces.reduce((total, item) => total + item.edir + item.equb, 0);
  const edirTotal = workspaces.EDIR.active + workspaces.EDIR.suspended + workspaces.EDIR.other;
  const equbTotal = workspaces.EQUB.active + workspaces.EQUB.suspended + workspaces.EQUB.other;
  const pendingTotal = pendingRegistrations.EDIR + pendingRegistrations.EQUB;
  const attention = [
    { count: pendingRegistrations.EDIR, tone: "amber", title: "EDIR registrations", detail: "Registration requests awaiting approval", href: "/platform/edir" },
    { count: pendingRegistrations.EQUB, tone: "amber", title: "EQUB registrations", detail: "Registration requests awaiting approval", href: "/platform/equb" },
    { count: edirSubscriptions.inGrace, tone: "red", title: "EDIRs in grace period", detail: "Plan expired; read-only until renewed", href: "/platform/edir" },
    { count: edirSubscriptions.lapsed, tone: "red", title: "EDIRs suspended for non-renewal", detail: "Officers and members cannot sign in", href: "/platform/edir" },
    { count: edirSubscriptions.expiringSoon, tone: "violet", title: "Plans expiring soon", detail: "EDIR plans ending within 10 days", href: "/platform/edir" },
    { count: edirSubscriptions.noPlan, tone: "blue", title: "EDIRs without a plan", detail: "No active subscription assigned", href: "/platform/edir" },
  ];

  return (
    <div className="ui-workflow demo-dashboard">
      <div className="demo-metrics-grid">
        <DemoMetric label="Active tenants" value={tenants.active.toLocaleString()} note={`${tenants.total.toLocaleString()} organizations in total`} tone="blue" icon="▣" />
        <DemoMetric label="EDIR workspaces" value={edirTotal.toLocaleString()} note={`${workspaces.EDIR.active.toLocaleString()} active · ${workspaces.EDIR.suspended.toLocaleString()} suspended`} tone="green" icon="◉" />
        <DemoMetric label="EQUB workspaces" value={equbTotal.toLocaleString()} note={`${workspaces.EQUB.active.toLocaleString()} active · ${workspaces.EQUB.suspended.toLocaleString()} suspended`} tone="violet" icon="◌" />
        <DemoMetric label="Onboarding queue" value={pendingTotal.toLocaleString()} note={`${pendingRegistrations.EDIR} EDIR · ${pendingRegistrations.EQUB} EQUB awaiting approval`} tone="amber" icon="◷" />
      </div>

      <div className="demo-dashboard-grid">
        <SectionCard title="Tenant growth">
          <p className="overview-chart-note">{newThisPeriod.toLocaleString()} workspaces created in the last 12 months</p>
          <BarChart
            ariaLabel="New EDIR and EQUB workspaces per month, last 12 months"
            categories={monthlyNewWorkspaces.map((item) => shortMonth(item.month))}
            series={[
              { label: "EDIR", color: CHART_COLORS.blue, values: monthlyNewWorkspaces.map((item) => item.edir) },
              { label: "EQUB", color: CHART_COLORS.orange, values: monthlyNewWorkspaces.map((item) => item.equb) },
            ]}
            height={190}
            emptyMessage="No workspaces were created in the last 12 months."
          />
        </SectionCard>
        <SectionCard title="Service health">
          <ul className="demo-service-list">
            <li><span className="demo-service-mark">SMS</span><span><strong>SMS delivery</strong><small>Primary provider  -  99.8% delivery</small></span><DemoBadge tone="success">Operational</DemoBadge></li>
            <li><span className="demo-service-mark">PAY</span><span><strong>Payment references</strong><small>Reconciliation gateway  -  99.9% uptime</small></span><DemoBadge tone="success">Operational</DemoBadge></li>
            <li><span className="demo-service-mark">PUSH</span><span><strong>Push notifications</strong><small>2 queues need attention</small></span><DemoBadge tone="warning">Degraded</DemoBadge></li>
          </ul>
        </SectionCard>
        <SectionCard title="Tenant directory">
          {recentWorkspaces.length ? <div className="demo-table-wrap"><table className="demo-table">
            <thead><tr><th>Workspace</th><th>Product</th><th>Plan</th><th>Status</th></tr></thead>
            <tbody>{recentWorkspaces.map((workspace) => <tr key={`${workspace.product}-${workspace.tenantName}-${workspace.name}-${workspace.createdAt}`}>
              <td><strong>{workspace.name}</strong><small>{workspace.tenantName} · {formatDate(workspace.createdAt)}</small></td>
              <td>{workspace.product}</td>
              <td>{workspace.planName ?? "—"}</td>
              <td><DemoBadge tone={statusTone(workspace.status)}>{statusLabel(workspace.status)}</DemoBadge></td>
            </tr>)}</tbody>
          </table></div> : <p className="ui-muted">No workspaces yet.</p>}
        </SectionCard>
        <SectionCard title="Needs attention">
          <div className="chart-card-visual"><MiniSplit ariaLabel="EDIR subscription health" segments={[
            { label: "Current", value: edirSubscriptions.current, color: CHART_COLORS.blue },
            { label: "Expiring soon", value: edirSubscriptions.expiringSoon, color: CHART_COLORS.yellow },
            { label: "In grace", value: edirSubscriptions.inGrace, color: CHART_COLORS.orange },
            { label: "Suspended", value: edirSubscriptions.lapsed, color: CHART_COLORS.red },
            { label: "No plan", value: edirSubscriptions.noPlan, color: CHART_COLORS.muted },
          ]} /></div>
          <ul className="demo-attention-list">
            {attention.map((item) => <li key={item.title}><a className="platform-attention-link" href={item.href}>
              <span className={`demo-attention-count demo-attention-count--${item.tone}`}>{item.count}</span>
              <span><strong>{item.title}</strong><small>{item.detail}</small></span>
              <span className="demo-row-arrow">›</span>
            </a></li>)}
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
