import { EmptyState, SectionCard } from "../../components/ui";
import { DemoActivityFeed, DemoBadge, DemoMetric } from "../dashboard/demo-widgets";

type EqubDashboardData = {
  monthlyFinancialTotals: { month: string; income: string; expenses: string }[];
  yearIncomeTotal: string;
  yearExpenseTotal: string;
};

function financialMonth(value: string) {
  const date = new Date(`${value}-01T00:00:00.000Z`);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(date)
    : value;
}

function cash(value: string | number) {
  const amount = Number(value);
  return `ETB ${Number.isFinite(amount) ? amount.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"}`;
}

const cycles = [
  { name: "Abay Weekly Equb", participants: "32 / 40", contribution: "ETB 2,000", next: "Nov 08", progress: 82, status: "Active", tone: "success" as const },
  { name: "Unity Monthly Group", participants: "24 / 24", contribution: "ETB 5,000", next: "Nov 12", progress: 67, status: "Active", tone: "success" as const },
  { name: "Hidar Savings Circle", participants: "18 / 20", contribution: "ETB 1,500", next: "Nov 15", progress: 45, status: "Active", tone: "success" as const },
  { name: "Community Rotating Fund", participants: "16 / 20", contribution: "ETB 3,000", next: "Nov 19", progress: 25, status: "Ready", tone: "warning" as const },
];

export function EqubDemoDashboard({ dashboard }: { dashboard?: EqubDashboardData }) {
  const monthlyFinancialTotals = dashboard?.monthlyFinancialTotals ?? [];
  const largestMonthlyTotal = Math.max(1, ...monthlyFinancialTotals.flatMap((item) => [Number(item.income) || 0, Number(item.expenses) || 0]));
  const availableCapital = (Number(dashboard?.yearIncomeTotal) || 0) - (Number(dashboard?.yearExpenseTotal) || 0);
  return (
    <div className="demo-dashboard">
      <div className="demo-metrics-grid demo-metrics-grid--five">
        <DemoMetric label="Active cycles" value="7" change="+1" note="Across this organization" tone="blue" icon="◷" />
        <DemoMetric label="Participants" value="146" change="+8.4%" note="Active cycle positions" tone="green" icon="♙" />
        <DemoMetric label="Contributions collected" value="87%" note="ETB 642,000 of ETB 738,000" tone="violet" icon="↗" />
        <DemoMetric label="Payouts to review" value="4" note="2 awaiting authorization" tone="amber" icon="◎" />
        <DemoMetric label="Next session" value="Nov 08" note="Abay Weekly Equb  -  32 expected" tone="blue" icon="▦" />
      </div>

      <SectionCard title="Monthly cash flow">
          <div className="edir-financial-year-totals">
            <div className="edir-financial-year-total edir-financial-year-total--income"><span>Year income</span><strong>{cash(dashboard?.yearIncomeTotal ?? "0")}</strong></div>
            <div className="edir-financial-year-total edir-financial-year-total--expense"><span>Year expenses</span><strong>{cash(dashboard?.yearExpenseTotal ?? "0")}</strong></div>
            <div className={`edir-financial-year-total edir-financial-year-total--capital${availableCapital < 0 ? " is-negative" : ""}`}><span>Available capital (year to date)</span><strong>{cash(availableCapital)}</strong></div>
          </div>
          {monthlyFinancialTotals.length ? <div className="edir-financial-chart-grid" role="list" aria-label="EQUB monthly income and expenses">
            {monthlyFinancialTotals.map((item) => {
              const income = Number(item.income) || 0;
              const expenses = Number(item.expenses) || 0;
              const incomeFill = income === 0 ? 0 : Math.max(2, income / largestMonthlyTotal * 100);
              const expenseFill = expenses === 0 ? 0 : Math.max(2, expenses / largestMonthlyTotal * 100);
              return <article className="edir-financial-month-card" role="listitem" key={item.month} aria-label={`${financialMonth(item.month)}: income ${cash(item.income)}, expenses ${cash(item.expenses)}`}>
                <h3>{financialMonth(item.month)}</h3>
                <div className="edir-financial-series-row"><span>Income</span><div className="edir-financial-series-track" aria-hidden="true"><i className="edir-financial-series-bar edir-financial-series-bar--income" style={{ width: `${incomeFill}%` }} /></div><strong>{cash(item.income)}</strong></div>
                <div className="edir-financial-series-row"><span>Expenses</span><div className="edir-financial-series-track" aria-hidden="true"><i className="edir-financial-series-bar edir-financial-series-bar--expense" style={{ width: `${expenseFill}%` }} /></div><strong>{cash(item.expenses)}</strong></div>
              </article>;
            })}
          </div> : <EmptyState title="No financial records">Monthly income and expenses will appear here when recorded.</EmptyState>}
      </SectionCard>

      <div className="demo-dashboard-grid">
        <SectionCard title="Cycle readiness" description="Participant setup and upcoming rotation activity.">
          <div className="demo-readiness-score"><div><strong>5 of 7</strong><span>cycles active</span></div><div className="demo-readiness-ring"><span>71%</span></div></div>
          <div className="demo-readiness-list"><div><span>Ready for activation</span><strong>1 cycle</strong></div><div><span>Draft configuration</span><strong>1 cycle</strong></div><div><span>Upcoming turns this month</span><strong>6 payouts</strong></div></div>
        </SectionCard>
        <SectionCard title="Current cycles" description="Progress, participant capacity, and next payout date.">
          <div className="demo-table-wrap"><table className="demo-table demo-cycle-table"><thead><tr><th>Cycle</th><th>Positions</th><th>Contribution</th><th>Next turn</th><th>Status</th></tr></thead><tbody>{cycles.map((cycle) => <tr key={cycle.name}><td><strong>{cycle.name}</strong><div className="demo-progress-line"><span style={{ width: `${cycle.progress}%` }} /></div><small>{cycle.progress}% complete</small></td><td>{cycle.participants}</td><td>{cycle.contribution}</td><td>{cycle.next}</td><td><DemoBadge tone={cycle.tone}>{cycle.status}</DemoBadge></td></tr>)}</tbody></table></div>
        </SectionCard>
        <SectionCard title="Needs attention" description="Items for organizers and treasurers to review.">
          <ul className="demo-attention-list">
            <li><span className="demo-attention-count demo-attention-count--amber">12</span><span><strong>Missed contributions</strong><small>Across 3 active cycles</small></span><span className="demo-row-arrow">›</span></li>
            <li><span className="demo-attention-count demo-attention-count--violet">2</span><span><strong>Payout authorization</strong><small>Awaiting authorized review</small></span><span className="demo-row-arrow">›</span></li>
            <li><span className="demo-attention-count demo-attention-count--blue">3</span><span><strong>Session reconciliation</strong><small>Attendance and collections to confirm</small></span><span className="demo-row-arrow">›</span></li>
            <li><span className="demo-attention-count demo-attention-count--green">1</span><span><strong>Cycle closure</strong><small>Ready for final reconciliation</small></span><span className="demo-row-arrow">›</span></li>
          </ul>
        </SectionCard>
      </div>
      <SectionCard title="Recent activity" description="Recent cycle, collection, session, and payout events.">
        <DemoActivityFeed items={[
          { title: "Contribution recorded", detail: "Abay Weekly Equb  -  collection session reconciled", time: "22 min ago", tone: "green" },
          { title: "Rotation result confirmed", detail: "Unity Monthly Group  -  turn 09 assigned", time: "1 hour ago", tone: "violet" },
          { title: "Session attendance saved", detail: "Hidar Savings Circle  -  18 participants present", time: "Yesterday", tone: "blue" },
          { title: "Payout evidence attached", detail: "Community Rotating Fund  -  awaiting authorization", time: "Yesterday", tone: "amber" },
        ]} />
      </SectionCard>
    </div>
  );
}
