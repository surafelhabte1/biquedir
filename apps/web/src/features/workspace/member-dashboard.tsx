import type { MemberPortalDashboard } from "../../../../../packages/contracts/src/platform/member-portal.ts";
import { DataTable, EmptyState, PageHeader, SectionCard, StatusBadge, SummaryMetric } from "../../components/ui";
import { formatDate, money } from "../../components/ui/format";

function edirMoney(value: string) {
  return money(value, "ETB");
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
  const current = dashboard.participations.filter((p) => p.status === "ACTIVE").length;

  return <div className="ui-workflow member-dashboard">
    <PageHeader eyebrow="EQUB" title={`Welcome, ${dashboard.personName}`} />
    <div className="ui-summary">
      <SummaryMetric label="Participations" value={count} hint={`${current} active`} tone="blue" />
      <SummaryMetric label="Contributions" value={dashboard.contributions.length} hint="Scheduled items" tone="green" />
      <SummaryMetric label="Assigned turns" value={dashboard.participations.filter((i) => i.turnNumber !== null).length} hint="Across cycles" tone="violet" />
    </div>

    <SectionCard title="My participations">
      {dashboard.participations.length ? <DataTable caption="My EQUB participations"><thead><tr><th>Cycle</th><th>Position</th><th>Payout turn</th><th>Status</th></tr></thead><tbody>{dashboard.participations.map((item) => <tr key={`${item.cycleName}-${item.positionNumber}`}><td>{item.cycleName}</td><td>{item.positionNumber}</td><td>{item.turnNumber ?? "Not assigned"}</td><td><StatusBadge status={item.status} /></td></tr>)}</tbody></DataTable> : <EmptyState title="No participations">Your administrator will add you to a cycle.</EmptyState>}
    </SectionCard>
    <SectionCard title="My contributions">
      {dashboard.contributions.length ? <DataTable caption="My EQUB contributions"><thead><tr><th>Cycle</th><th>Due date</th><th>Amount</th><th>Status</th></tr></thead><tbody>{dashboard.contributions.map((item, index) => <tr key={`${item.cycleName}-${item.dueDate}-${index}`}><td>{item.cycleName}</td><td>{item.dueDate ? formatDate(item.dueDate) : "—"}</td><td>{money(item.amount, item.currency)}</td><td><StatusBadge status={item.status} /></td></tr>)}</tbody></DataTable> : <EmptyState title="No contributions yet">Scheduled contributions will appear when your cycle is configured.</EmptyState>}
    </SectionCard>
  </div>;
}

function EdirMemberOverview({ dashboard }: { dashboard: Extract<MemberPortalDashboard, { product: "EDIR" }> }) {
  const contributionSummary = summarizeContributions(dashboard.contributions ?? []);
  const activeMemberships = dashboard.memberships.filter((i) => i.status === "ACTIVE").length;
  const householdMembers = dashboard.memberships.reduce((t, i) => t + i.familyCount, 0);
  const openBenefits = dashboard.memberships.reduce((t, i) => t + i.openBenefitCases, 0);
  const openContributions = contributionSummary.reduce((t, i) => t + i.openCount, 0);
  const outstandingValue = contributionSummary.length === 1
    ? edirMoney(contributionSummary[0]!.outstandingAmount)
    : "ETB 0.00";

  return <div className="ui-workflow member-dashboard">
    <PageHeader eyebrow="EDIR" title={`Welcome, ${dashboard.personName}`} />
    <div className="ui-summary">
      <SummaryMetric label="Active memberships" value={activeMemberships} hint={`${dashboard.memberships.length} total`} tone="blue" />
      <SummaryMetric label="Household" value={householdMembers} tone="violet" />
      <SummaryMetric label="Open benefit cases" value={openBenefits} tone="amber" />
      <SummaryMetric label="Unpaid balance" value={outstandingValue} hint={`${openContributions} unpaid`} tone={openContributions ? "amber" : "blue"} />
    </div>

    <SectionCard title="Contribution position">
      {contributionSummary.length ? <dl className="ui-config-grid">
        {contributionSummary.map((item) => <div key={item.currency}>
          <dt>Outstanding</dt>
          <dd>{edirMoney(item.outstandingAmount)} · {item.openCount} unpaid</dd>
        </div>)}
      </dl> : <EmptyState title="No contribution obligations">Recorded obligations will appear here.</EmptyState>}
    </SectionCard>

    <SectionCard title="Benefit cases">
      {openBenefits ? <ul className="ui-list">{dashboard.memberships.filter((i) => i.openBenefitCases > 0).map((i) => <li key={i.workspaceName}><strong>{i.workspaceName}</strong> — {i.openBenefitCases} open</li>)}</ul> : <EmptyState title="No open benefit cases" />}
    </SectionCard>

    <SectionCard title="My memberships">
      {dashboard.memberships.length ? <DataTable caption="My EDIR memberships"><thead><tr><th>EDIR</th><th>Index</th><th>Joined</th><th>Household</th><th>Status</th></tr></thead><tbody>{dashboard.memberships.map((m) => <tr key={`${m.workspaceName}-${m.memberNumber}`}><td><strong>{m.workspaceName}</strong></td><td>{m.memberNumber}</td><td>{formatDate(m.joinedAt)}</td><td>{m.familyCount}</td><td><StatusBadge status={m.status} /></td></tr>)}</tbody></DataTable> : <EmptyState title="No memberships" />}
    </SectionCard>

    <SectionCard title="Contribution obligations">
      {dashboard.contributions.length ? <DataTable caption="EDIR contributions"><thead><tr><th>EDIR</th><th>Due date</th><th>Amount</th><th>Status</th></tr></thead><tbody>{dashboard.contributions.map((item, index) => <tr key={`${item.workspaceName}-${item.dueDate}-${index}`}><td>{item.workspaceName}</td><td>{formatDate(item.dueDate)}</td><td>{edirMoney(item.amount)}</td><td><StatusBadge status={Number(item.outstandingAmount) > 0 ? "SETUP" : "ACTIVE"} label={Number(item.outstandingAmount) > 0 ? "Unpaid" : "Paid"} /></td></tr>)}</tbody></DataTable> : <EmptyState title="No obligations yet" />}
    </SectionCard>
  </div>;
}
