import type { PlatformOverviewStats } from "../../../../../packages/contracts/src/platform/platform-overview.ts";
import { Notice, SectionCard } from "../../components/ui";
import { formatDate } from "../../components/ui/format";
import { BarChart, MiniSplit } from "../../components/charts";
import { CHART_COLORS } from "../../components/charts/colors";
import { getApiOrigin } from "../../lib/api-origin";
import { DemoBadge } from "../dashboard/demo-widgets";
import { getT } from "../../i18n/server";
import { ethiopianMonthKey, ethiopianMonthName } from "../../i18n/ethiopian";
import { SubscriptionPlanRequestQueue } from "./subscription-plan-request-queue";

function chartMonthLabel(value: string, locale: "en" | "am") {
  const ethiopianKey = /^EC-\d{4}-(\d{2})$/.exec(value);
  const gregorianKey = /^(\d{4})-(\d{2})$/.exec(value);
  const month = ethiopianKey
    ? Number(ethiopianKey[1])
    : gregorianKey
      ? Number(ethiopianMonthKey(`${gregorianKey[1]}-${gregorianKey[2]}-15`).split("-")[1])
      : Number.NaN;
  return month >= 1 && month <= 13 ? ethiopianMonthName(month, locale) : value;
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
  const t = await getT();
  const stats = await readOverviewStats(cookie);
  if (!stats) return <div className="ui-workflow demo-dashboard"><Notice tone="error">{t("The platform overview could not be loaded. Restart the API server and refresh this page.")}</Notice></div>;

  const { tenants, workspaces, pendingRegistrations, edirSubscriptions, collectedMoney, monthlyNewWorkspaces, recentWorkspaces, pendingRoundPayments = [] } = stats;
  const newThisPeriod = monthlyNewWorkspaces.reduce((total, item) => total + item.edir + item.equb, 0);
  const edirTotal = workspaces.EDIR.active + workspaces.EDIR.suspended + workspaces.EDIR.other;
  const equbTotal = workspaces.EQUB.active + workspaces.EQUB.suspended + workspaces.EQUB.other;
  const pendingTotal = pendingRegistrations.EDIR + pendingRegistrations.EQUB;
  const formatEtb = (amount: string) => `ETB ${Number(amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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
        <article className="member-dashboard-metric member-dashboard-metric--blue"><span>{t("Active tenants")}</span><strong>{tenants.active.toLocaleString()}</strong><small>{t("{count} organizations in total", { count: tenants.total })}</small></article>
        <article className="member-dashboard-metric member-dashboard-metric--green"><span>{t("EDIR workspaces")}</span><strong>{edirTotal.toLocaleString()}</strong><small>{t("{active} active · {suspended} suspended", { active: workspaces.EDIR.active, suspended: workspaces.EDIR.suspended })}</small></article>
        <article className="member-dashboard-metric member-dashboard-metric--violet"><span>{t("EQUB workspaces")}</span><strong>{equbTotal.toLocaleString()}</strong><small>{t("{active} active · {suspended} suspended", { active: workspaces.EQUB.active, suspended: workspaces.EQUB.suspended })}</small></article>
        <article className="member-dashboard-metric member-dashboard-metric--amber"><span>{t("Onboarding queue")}</span><strong>{pendingTotal.toLocaleString()}</strong><small>{t("{edir} EDIR · {equb} EQUB awaiting approval", { edir: pendingRegistrations.EDIR, equb: pendingRegistrations.EQUB })}</small></article>
        <article className="member-dashboard-metric member-dashboard-metric--green"><span>{t("Subscription money collected")}</span><strong>{formatEtb(collectedMoney.subscriptionEtb)}</strong></article>
        <article className="member-dashboard-metric member-dashboard-metric--blue"><span>{t("Money collected in EDIR")}</span><strong>{formatEtb(collectedMoney.edirEtb)}</strong><small>{t("Recorded EDIR member payments")}</small></article>
        <article className="member-dashboard-metric member-dashboard-metric--violet"><span>{t("Money collected in EQUB")}</span><strong>{formatEtb(collectedMoney.equbEtb)}</strong><small>{t("Recorded EQUB member payments")}</small></article>
      </div>

      <div className="demo-dashboard-grid">
        <SectionCard title={t("Tenant growth")}>
          <p className="overview-chart-note">{t("{count} workspaces created since Meskerem", { count: newThisPeriod })}</p>
          <BarChart
            ariaLabel={t("New EDIR and EQUB workspaces per month this Ethiopian year")}
            categories={monthlyNewWorkspaces.map((item) => chartMonthLabel(item.month, t.locale))}
            series={[
              { label: "EDIR", color: CHART_COLORS.blue, values: monthlyNewWorkspaces.map((item) => item.edir) },
              { label: "EQUB", color: CHART_COLORS.orange, values: monthlyNewWorkspaces.map((item) => item.equb) },
            ]}
            height={190}
            emptyMessage={t("No workspaces were created this Ethiopian year.")}
          />
        </SectionCard>
        <SectionCard title={t("EQUB round payments awaiting approval")}>
          {pendingRoundPayments.length ? <ul className="demo-attention-list platform-round-payment-list">
            {pendingRoundPayments.map((payment) => {
              const query = new URLSearchParams({
                focusTenantId: payment.tenantId,
                focusWorkspaceId: payment.workspaceId,
                focusCycleId: payment.cycleId,
                focusInstallmentId: payment.installmentId,
              });
              return <li key={payment.installmentId}><a className="platform-attention-link" href={`/platform/equb?${query.toString()}`}>
                <span className="demo-attention-count demo-attention-count--amber">{t("#{number}", { number: payment.installmentNo })}</span>
                <span><strong>{payment.workspaceName} · {payment.cycleName}</strong><small>{payment.tenantName} · ETB {Number(payment.amountEtb).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · {payment.paymentMethod ?? t("Payment submitted")} · {formatDate(payment.submittedAt, t.locale)}</small></span>
                <span className="demo-row-arrow" aria-hidden="true">›</span>
              </a></li>;
            })}
          </ul> : <p className="ui-muted">{t("No EQUB round payments are waiting for approval.")}</p>}
        </SectionCard>
        <SectionCard title={t("EDIR and EQUB plan or capacity requests")}>
          <SubscriptionPlanRequestQueue />
        </SectionCard>
        <SectionCard title={t("Tenant directory")}>
          {recentWorkspaces.length ? <div className="demo-table-wrap"><table className="demo-table">
            <thead><tr><th>{t("Workspace")}</th><th>{t("Product")}</th><th>{t("Plan")}</th><th>{t("Status")}</th></tr></thead>
            <tbody>{recentWorkspaces.map((workspace) => <tr key={`${workspace.product}-${workspace.tenantName}-${workspace.name}-${workspace.createdAt}`}>
              <td><strong>{workspace.name}</strong><small>{workspace.tenantName} · {formatDate(workspace.createdAt, t.locale)}</small></td>
              <td>{workspace.product}</td>
              <td>{workspace.planName ?? "—"}</td>
              <td><DemoBadge tone={statusTone(workspace.status)}>{t(statusLabel(workspace.status))}</DemoBadge></td>
            </tr>)}</tbody>
          </table></div> : <p className="ui-muted">{t("No workspaces yet.")}</p>}
        </SectionCard>
        <SectionCard title={t("Needs attention")}>
          <div className="chart-card-visual"><MiniSplit ariaLabel={t("EDIR subscription health")} segments={[
            { label: t("Current"), value: edirSubscriptions.current, color: CHART_COLORS.blue },
            { label: t("Expiring soon"), value: edirSubscriptions.expiringSoon, color: CHART_COLORS.yellow },
            { label: t("In grace"), value: edirSubscriptions.inGrace, color: CHART_COLORS.orange },
            { label: t("Suspended"), value: edirSubscriptions.lapsed, color: CHART_COLORS.red },
            { label: t("No plan"), value: edirSubscriptions.noPlan, color: CHART_COLORS.muted },
          ]} /></div>
          <ul className="demo-attention-list">
            {attention.map((item) => <li key={item.title}><a className="platform-attention-link" href={item.href}>
              <span className={`demo-attention-count demo-attention-count--${item.tone}`}>{item.count}</span>
              <span><strong>{t(item.title)}</strong><small>{t(item.detail)}</small></span>
              <span className="demo-row-arrow">›</span>
            </a></li>)}
          </ul>
        </SectionCard>
      </div>
    </div>
  );
}
