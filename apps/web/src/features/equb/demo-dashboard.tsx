import { SectionCard } from "../../components/ui";
import { DemoActivityFeed, DemoBadge, DemoBars, DemoMetric } from "../dashboard/demo-widgets";

const cycles = [
  { name: "Abay Weekly Equb", participants: "32 / 40", contribution: "ETB 2,000", next: "Nov 08", progress: 82, status: "Active", tone: "success" as const },
  { name: "Unity Monthly Group", participants: "24 / 24", contribution: "ETB 5,000", next: "Nov 12", progress: 67, status: "Active", tone: "success" as const },
  { name: "Hidar Savings Circle", participants: "18 / 20", contribution: "ETB 1,500", next: "Nov 15", progress: 45, status: "Active", tone: "success" as const },
  { name: "Community Rotating Fund", participants: "16 / 20", contribution: "ETB 3,000", next: "Nov 19", progress: 25, status: "Ready", tone: "warning" as const },
];

export function EqubDemoDashboard() {
  return (
    <div className="demo-dashboard">
      <div className="demo-metrics-grid demo-metrics-grid--five">
        <DemoMetric label="Active cycles" value="7" change="+1" note="Across this organization" tone="blue" icon="◷" />
        <DemoMetric label="Participants" value="146" change="+8.4%" note="Active cycle positions" tone="green" icon="♙" />
        <DemoMetric label="Contributions collected" value="87%" note="ETB 642,000 of ETB 738,000" tone="violet" icon="↗" />
        <DemoMetric label="Payouts to review" value="4" note="2 awaiting authorization" tone="amber" icon="◎" />
        <DemoMetric label="Next session" value="Nov 08" note="Abay Weekly Equb  -  32 expected" tone="blue" icon="▦" />
      </div>

      <div className="demo-dashboard-grid">
        <SectionCard title="Collection performance" description="Cycle contributions received against scheduled amounts.">
          <DemoBars title="Collection performance" items={[{ label: "May", value: 76, display: "76%" }, { label: "Jun", value: 81, display: "81%" }, { label: "Jul", value: 79, display: "79%" }, { label: "Aug", value: 84, display: "84%" }, { label: "Sep", value: 82, display: "82%" }, { label: "Oct", value: 87, display: "87%" }]} />
          <div className="demo-chart-legend"><span><i className="demo-legend-dot" />Collected</span><span>ETB 96,000 outstanding</span></div>
        </SectionCard>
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
