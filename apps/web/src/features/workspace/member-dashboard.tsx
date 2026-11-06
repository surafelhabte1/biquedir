import type { MemberPortalDashboard } from "../../../../../packages/contracts/src/platform/member-portal.ts";
import { DataTable, EmptyState, PageHeader, SectionCard, StatusBadge, SummaryMetric } from "../../components/ui";
import { formatDate } from "../../components/ui/format";
import { DemoMetric } from "../dashboard/demo-widgets";

function money(value: string, currency: string) {
  return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(value));
}
function edirMoney(value: string) {
  const amount = Number(value);
  return `ETB ${Number.isFinite(amount) ? new Intl.NumberFormat("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount) : value}`;
}

function summarizeContributions(contributions: Extract<MemberPortalDashboard, { product: "EDIR" }>["contributions"]) {
  const byCurrency = new Map<string, {
    currency: string;
    obligationCount: number;
    openCount: number;
    scheduledAmount: number;
    paidAmount: number;
    outstandingAmount: number;
    nextDueDate: string | null;
  }>();

  for (const item of contributions ?? []) {
    const summary = byCurrency.get("ETB") ?? {
      currency: "ETB",
      obligationCount: 0,
      openCount: 0,
      scheduledAmount: 0,
      paidAmount: 0,
      outstandingAmount: 0,
      nextDueDate: null,
    };
    const amount = Number(item.amount) || 0;
    const paidAmount = Number(item.paidAmount) || 0;
    const outstandingAmount = Number(item.outstandingAmount) || Math.max(amount - paidAmount, 0);
    summary.obligationCount += 1;
    summary.scheduledAmount += amount;
    summary.paidAmount += paidAmount;
    summary.outstandingAmount += outstandingAmount;
    if (outstandingAmount > 0) {
      summary.openCount += 1;
      if (!summary.nextDueDate || item.dueDate < summary.nextDueDate) summary.nextDueDate = item.dueDate;
    }
    byCurrency.set("ETB", summary);
  }

  return [...byCurrency.values()].map((summary) => ({
    ...summary,
    scheduledAmount: String(summary.scheduledAmount),
    paidAmount: String(summary.paidAmount),
    outstandingAmount: String(summary.outstandingAmount),
  }));
}

export function MemberDashboard({ dashboard }: { dashboard: MemberPortalDashboard }) {
  if (dashboard.product === "EDIR") return <EdirMemberOverview dashboard={dashboard} />;
  const count = dashboard.participations.length;
  const current = dashboard.participations.filter((participation) => participation.status === "ACTIVE").length;

  return <div className="ui-workflow member-dashboard">
    <PageHeader eyebrow="EQUB MEMBER PORTAL" title={`Welcome, ${dashboard.personName}`} description="Your EQUB participation, contribution schedule, and payout position." />
    <div className="ui-summary">
      <SummaryMetric label="EQUB participations" value={count} hint={`${current} active`} />
      <SummaryMetric label="Contribution records" value={dashboard.contributions.length} hint="Latest scheduled items" />
      <SummaryMetric label="Assigned turns" value={dashboard.participations.filter((item) => item.turnNumber !== null).length} hint="Across your cycles" />
    </div>

      <SectionCard title="My EQUB participations" description="Your current position and assigned payout turn in each cycle.">
        {dashboard.participations.length ? <DataTable caption="My EQUB participations"><thead><tr><th>Cycle</th><th>Position</th><th>Payout turn</th><th>Status</th></tr></thead><tbody>{dashboard.participations.map((item) => <tr key={`${item.cycleName}-${item.positionNumber}`}><td>{item.cycleName}</td><td>{item.positionNumber}</td><td>{item.turnNumber ?? "Not assigned"}</td><td><StatusBadge status={item.status} /></td></tr>)}</tbody></DataTable> : <EmptyState title="No EQUB participations">Your administrator will add you to a cycle before your participation appears here.</EmptyState>}
      </SectionCard>
      <SectionCard title="My contributions" description="Your scheduled cycle contributions and their current status.">
        {dashboard.contributions.length ? <DataTable caption="My EQUB contributions"><thead><tr><th>Cycle</th><th>Due date</th><th>Amount</th><th>Status</th></tr></thead><tbody>{dashboard.contributions.map((item, index) => <tr key={`${item.cycleName}-${item.dueDate}-${index}`}><td>{item.cycleName}</td><td>{item.dueDate ? formatDate(item.dueDate) : "Not scheduled"}</td><td>{money(item.amount, item.currency)}</td><td><StatusBadge status={item.status} /></td></tr>)}</tbody></DataTable> : <EmptyState title="No contribution schedule">Scheduled contributions will appear when your cycle is configured.</EmptyState>}
      </SectionCard>
  </div>;
}

function EdirMemberOverview({ dashboard }: { dashboard: Extract<MemberPortalDashboard, { product: "EDIR" }> }) {
  const contributionSummary = summarizeContributions(dashboard.contributions ?? []);
  const activeMemberships = dashboard.memberships.filter((item) => item.status === "ACTIVE").length;
  const householdMembers = dashboard.memberships.reduce((total, item) => total + item.familyCount, 0);
  const openBenefits = dashboard.memberships.reduce((total, item) => total + item.openBenefitCases, 0);
  const openContributions = contributionSummary.reduce((total, item) => total + item.openCount, 0);
  const organizations = new Set(dashboard.memberships.map((item) => item.workspaceName)).size;
  const nextDueDate = contributionSummary.map((item) => item.nextDueDate).filter((value): value is string => !!value).sort()[0];
  const outstandingValue = contributionSummary.length === 1
    ? edirMoney(contributionSummary[0]!.outstandingAmount)
    : "ETB 0.00";

  return <div className="demo-dashboard member-dashboard">
    <div className="demo-metrics-grid demo-metrics-grid--five">
      <DemoMetric label="Active memberships" value={String(activeMemberships)} note={`${dashboard.memberships.length} total membership records`} tone="blue" icon="ED" />
      <DemoMetric label="EDIR organizations" value={String(organizations)} note="Organizations where you are registered" tone="green" icon="ORG" />
      <DemoMetric label="Household members" value={String(householdMembers)} note="Includes you as head of household" tone="violet" icon="HM" />
      <DemoMetric label="Open benefit cases" value={String(openBenefits)} note="Across your EDIR memberships" tone="amber" icon="BC" />
      <DemoMetric label="Unpaid contribution balance" value={outstandingValue} note={`${openContributions} unpaid contribution${openContributions === 1 ? "" : "s"}`} tone={openContributions ? "amber" : "blue"} icon="ETB" />
    </div>

    <div className="demo-dashboard-grid">
      <SectionCard title="Contribution position" description="Your recorded obligations and allocated payments.">
        {contributionSummary.length ? <div className="demo-status-breakdown">
          {contributionSummary.map((item) => <div key={item.currency}>
            <span className="demo-status-color demo-status-color--blue" /><span>ETB</span>
            <strong>{edirMoney(item.outstandingAmount)}</strong>
            <small>{item.openCount} unpaid contribution{item.openCount === 1 ? "" : "s"}</small>
          </div>)}
          {nextDueDate && <div className="member-next-due"><span>Next due date</span><strong>{formatDate(nextDueDate)}</strong></div>}
        </div> : <EmptyState title="No contribution obligations">Recorded contribution obligations will appear here.</EmptyState>}
      </SectionCard>

      <SectionCard title="Benefit cases" description="Open cases associated with your EDIR memberships.">
        {openBenefits ? <ul className="demo-attention-list">{dashboard.memberships.filter((item) => item.openBenefitCases > 0).map((item) => <li key={item.workspaceName}>
          <span className="demo-attention-count demo-attention-count--violet">{item.openBenefitCases}</span>
          <span><strong>{item.workspaceName}</strong><small>Open benefit cases</small></span>
        </li>)}</ul> : <EmptyState title="No open benefit cases">Any open benefit cases will appear here.</EmptyState>}
      </SectionCard>
    </div>

    <SectionCard title="My memberships" description="Your member index, joining date, household size, and current status.">
      {dashboard.memberships.length ? <DataTable caption="My EDIR memberships"><thead><tr><th>EDIR</th><th>Index</th><th>Joined</th><th>Household</th><th>Status</th></tr></thead><tbody>{dashboard.memberships.map((membership) => <tr key={`${membership.workspaceName}-${membership.memberNumber}`}><td><strong>{membership.workspaceName}</strong></td><td>{membership.memberNumber}</td><td>{formatDate(membership.joinedAt)}</td><td>{membership.familyCount}</td><td><StatusBadge status={membership.status} /></td></tr>)}</tbody></DataTable> : <EmptyState title="No membership records">Your EDIR membership will appear here after your administrator registers you.</EmptyState>}
    </SectionCard>

    <SectionCard title="Recent contribution obligations" description="The next recorded dues for your EDIR memberships.">
      {dashboard.contributions.length ? <DataTable caption="Recent EDIR contribution obligations"><thead><tr><th>EDIR</th><th>Due date</th><th>Amount (ETB)</th><th>Payment status</th></tr></thead><tbody>{dashboard.contributions.map((item, index) => <tr key={`${item.workspaceName}-${item.dueDate}-${index}`}><td>{item.workspaceName}</td><td>{formatDate(item.dueDate)}</td><td>{edirMoney(item.amount)}</td><td><StatusBadge status={Number(item.outstandingAmount) > 0 ? "SETUP" : "ACTIVE"} label={Number(item.outstandingAmount) > 0 ? "Unpaid" : "Paid"} /></td></tr>)}</tbody></DataTable> : <EmptyState title="No contribution obligations">New contribution obligations will appear here when they are recorded.</EmptyState>}
    </SectionCard>
  </div>;
}
