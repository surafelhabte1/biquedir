import { SectionCard } from "../../components/ui";
import { DemoActivityFeed, DemoBars, DemoMetric } from "../dashboard/demo-widgets";

export function EdirDemoDashboard({ membersHref }: { membersHref: string }) {
  return (
    <div className="demo-dashboard">
      <div className="demo-metrics-grid demo-metrics-grid--five">
        <DemoMetric label="Active members" value="1,284" change="+2.9%" note="36 joined this month" tone="blue" icon="♙" />
        <DemoMetric label="Contributions collected" value="ETB 84,250" change="91%" note="of ETB 92,500 expected" tone="green" icon="↗" />
        <DemoMetric label="Outstanding balance" value="ETB 12,450" note="Across 73 member accounts" tone="amber" icon="◷" />
        <DemoMetric label="Open benefit cases" value="8" note="3 awaiting committee review" tone="violet" icon="◇" />
        <DemoMetric label="Next meeting" value="Nov 08" note="General assembly · 42 expected" tone="blue" icon="▦" />
      </div>

      <div className="demo-dashboard-grid">
        <SectionCard title="Contribution collections" description="Monthly collection performance against scheduled obligations.">
          <DemoBars title="Contribution collections" items={[{ label: "May", value: 64, display: "64%" }, { label: "Jun", value: 72, display: "72%" }, { label: "Jul", value: 78, display: "78%" }, { label: "Aug", value: 74, display: "74%" }, { label: "Sep", value: 86, display: "86%" }, { label: "Oct", value: 91, display: "91%" }]} />
          <div className="demo-chart-legend"><span><i className="demo-legend-dot" />Collected</span><span>Target: ETB 92,500</span></div>
        </SectionCard>
        <SectionCard title="Membership overview" description="Current member register status.">
          <div className="demo-status-breakdown">
            <div><span className="demo-status-color demo-status-color--green" /><span>Active</span><strong>1,284</strong><small>92%</small></div>
            <div><span className="demo-status-color demo-status-color--amber" /><span>Pending review</span><strong>46</strong><small>3%</small></div>
            <div><span className="demo-status-color demo-status-color--gray" /><span>Inactive</span><strong>68</strong><small>5%</small></div>
          </div>
          <div className="demo-inline-action"><a href={membersHref}>Open membership register <span aria-hidden="true">→</span></a></div>
        </SectionCard>
        <SectionCard title="Upcoming meetings" description="Governance calendar and expected attendance.">
          <div className="demo-table-wrap"><table className="demo-table"><thead><tr><th>Meeting</th><th>Date</th><th>Expected</th><th>Status</th></tr></thead><tbody>
            <tr><td><strong>General assembly</strong><small>Annual review</small></td><td>Nov 08</td><td>42 members</td><td><span className="demo-badge demo-badge--warning">Preparing</span></td></tr>
            <tr><td><strong>Committee meeting</strong><small>Monthly governance</small></td><td>Nov 12</td><td>9 officers</td><td><span className="demo-badge demo-badge--success">Scheduled</span></td></tr>
            <tr><td><strong>Contribution review</strong><small>Treasurer report</small></td><td>Nov 18</td><td>6 officers</td><td><span className="demo-badge demo-badge--success">Scheduled</span></td></tr>
          </tbody></table></div>
        </SectionCard>
        <SectionCard title="Work queue" description="Items that may need an authorized officer's attention.">
          <ul className="demo-attention-list">
            <li><span className="demo-attention-count demo-attention-count--violet">3</span><span><strong>Benefit approvals</strong><small>Awaiting committee decision</small></span><span className="demo-row-arrow">›</span></li>
            <li><span className="demo-attention-count demo-attention-count--amber">14</span><span><strong>Historical records</strong><small>Require source verification</small></span><span className="demo-row-arrow">›</span></li>
            <li><span className="demo-attention-count demo-attention-count--blue">5</span><span><strong>Collection reconciliation</strong><small>Paper records to review</small></span><span className="demo-row-arrow">›</span></li>
            <li><span className="demo-attention-count demo-attention-count--green">6</span><span><strong>Member updates</strong><small>Changes recorded this week</small></span><span className="demo-row-arrow">›</span></li>
          </ul>
        </SectionCard>
      </div>
      <SectionCard title="Recent activity" description="A traceable summary of recent EDIR operations.">
        <DemoActivityFeed items={[
          { title: "Contribution reconciled", detail: "Monthly collection · 18 payment references matched", time: "18 min ago", tone: "green" },
          { title: "Member registered", detail: "Membership record created and assigned a member number", time: "1 hour ago", tone: "blue" },
          { title: "Meeting decision recorded", detail: "Committee minutes added to governance history", time: "Yesterday", tone: "violet" },
          { title: "Historical entry verified", detail: "Source attribution and verification status updated", time: "Yesterday", tone: "amber" },
        ]} />
      </SectionCard>
    </div>
  );
}
