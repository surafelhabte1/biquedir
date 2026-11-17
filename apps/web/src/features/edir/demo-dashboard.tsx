import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";
import { DataTable, EmptyState, SectionCard } from "../../components/ui";
import { formatDate } from "../../components/ui/format";

function meetingDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Africa/Addis_Ababa" }).format(date)
    : "Unavailable";
}

function money(value: string) {
  const amount = Number(value);
  return `ETB ${Number.isFinite(amount) ? amount.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"}`;
}

const roleLabel = (role: string) => role === "MEMBER" ? "Member" : role.charAt(0) + role.slice(1).toLowerCase();
const withQuery = (href: string, key: string, value: string) => `${href}${href.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(value)}`;

export function EdirDashboard({ dashboard, membersHref, contributionsHref, obligationsHref, benefitsHref, governanceHref }: {
  dashboard: EdirContracts.Dashboard;
  membersHref: string;
  contributionsHref: string;
  obligationsHref: string;
  benefitsHref: string;
  governanceHref: string;
}) {
  // Handle an API process that has not yet restarted onto the current dashboard contract.
  const paymentReviewItems = dashboard.paymentReviewItems ?? [];
  const familyRequestItems = dashboard.familyRequestItems ?? [];
  const benefitCaseItems = dashboard.benefitCaseItems ?? [];
  const unpaidObligationItems = dashboard.unpaidObligationItems ?? [];
  const attentionCards = [
    { label: "Payments awaiting review", count: dashboard.pendingPaymentReviews, tone: "blue", href: contributionsHref, items: paymentReviewItems.map((item) => {
      const registerHref = item.type === "REGULAR_CONTRIBUTION" ? contributionsHref : obligationsHref;
      return { key: item.requestId, title: `#${item.memberNumber} ${item.memberName}`, detail: `${item.type.replaceAll("_", " ")}  -  ${money(item.amount)}  -  Submitted ${formatDate(item.submittedAt)}`, href: withQuery(registerHref, "focusPaymentRequest", item.requestId) };
    }) },
    { label: "Family requests awaiting review", count: dashboard.pendingFamilyRequests, tone: "violet", href: membersHref, items: familyRequestItems.map((item) => ({ key: item.requestId, title: `#${item.memberNumber} ${item.memberName}`, detail: `${item.relatedPersonName}  -  ${item.relationshipType.toLowerCase()}  -  Submitted ${formatDate(item.submittedAt)}`, href: withQuery(withQuery(membersHref, "focusMembership", item.membershipId), "focusFamilyRequest", item.requestId) })) },
    { label: "Open cases", count: dashboard.openBenefitCases, tone: "green", href: benefitsHref, items: benefitCaseItems.map((item) => ({ key: item.caseId, title: `#${item.memberNumber} ${item.memberName}`, detail: `${item.subjectName}  -  ${item.benefitType.replaceAll("_", " ")}  -  Opened ${formatDate(item.openedAt)}`, href: item.eventId ? withQuery(benefitsHref, "focusEvent", item.eventId) : benefitsHref })) },
    { label: "Unpaid Penalty Fees", count: dashboard.openObligations, tone: "amber", href: obligationsHref, items: unpaidObligationItems.map((item) => ({ key: item.obligationId, title: `#${item.memberNumber} ${item.memberName}`, detail: `${item.type.replaceAll("_", " ")}  -  ${money(item.amount)}  -  Due ${formatDate(item.dueDate)}`, href: withQuery(obligationsHref, "focusObligation", item.obligationId) })) },
  ];
  const metrics = [
    { label: "Active members", value: dashboard.activeMembers, hint: `${dashboard.inactiveMembers.toLocaleString()} inactive`, tone: "blue" },
    { label: "Family requests to review", value: dashboard.pendingFamilyRequests, hint: "Awaiting your decision", tone: "violet" },
    { label: "Unpaid Penalty Fees", value: dashboard.openObligations, hint: `${money(dashboard.outstandingAmount)} outstanding`, tone: "amber" },
    { label: "Payments to review", value: dashboard.pendingPaymentReviews, hint: "Member submissions", tone: "blue" },
    { label: "Open cases", value: dashboard.openBenefitCases, hint: "Awaiting follow-up", tone: "green" },
  ];

  return <div className="demo-dashboard edir-live-dashboard">
    <section className="member-dashboard-metrics edir-dashboard-metrics" aria-label="EDIR summary">
      {metrics.map((metric) => <article className={`member-dashboard-metric member-dashboard-metric--${metric.tone}`} key={metric.label}>
        <span>{metric.label}</span>
        <strong>{metric.value.toLocaleString()}</strong>
        <small>{metric.hint}</small>
      </article>)}
    </section>

    <section className="edir-dashboard-attention-section" aria-label="Needs attention">
      <div className="edir-dashboard-attention-grid">
        {attentionCards.map((card) => <SectionCard title={card.label} key={card.label} actions={<span className={`edir-dashboard-card-count edir-dashboard-card-count--${card.tone}`}>{card.count.toLocaleString()}</span>}>
          {card.items.length ? <ul className="edir-dashboard-record-list">{card.items.map((item) => <li key={item.key}><a href={item.href}><span className="edir-dashboard-record-title">{item.title}</span><span className="edir-dashboard-record-detail">{item.detail}</span><span className="edir-dashboard-record-arrow" aria-hidden="true">→</span></a></li>)}</ul> : card.count > 0 ? <p className="ui-muted edir-dashboard-clear">Record details are unavailable. Restart the API server and refresh this page.</p> : <p className="edir-dashboard-empty"><span aria-hidden="true">✓</span> Nothing needs attention</p>}
          {card.count > 0 && <a className="edir-dashboard-card-link" href={card.href}>View all <span aria-hidden="true">→</span></a>}
        </SectionCard>)}
      </div>
    </section>

    <div className="edir-dashboard-lower-grid">
      <SectionCard title="Upcoming meetings" description="The next scheduled meetings for this EDIR." actions={<a className="edir-dashboard-link" href={governanceHref}>View schedule <span aria-hidden="true">→</span></a>}>
        {dashboard.upcomingMeetings.length ? <DataTable caption="Upcoming EDIR meetings">
          <thead><tr><th>Meeting</th><th>Type</th><th>Scheduled</th></tr></thead>
          <tbody>{dashboard.upcomingMeetings.map((meeting) => <tr key={meeting.meetingId}>
            <td>{meeting.title}</td><td>{meeting.meetingType.replaceAll("_", " ").toLowerCase()}</td><td>{meetingDate(meeting.scheduledAt)}</td>
          </tr>)}</tbody>
        </DataTable> : <EmptyState title="No upcoming meetings">Scheduled meetings will appear here.</EmptyState>}
      </SectionCard>

      <SectionCard title="Recently added members" description="Latest entries in the membership register." actions={<a className="edir-dashboard-link" href={membersHref}>View all <span aria-hidden="true">→</span></a>}>
        {dashboard.recentMembers.length ? <div className="edir-dashboard-recent-members-table"><DataTable caption="Recently added EDIR members">
          <thead><tr><th>Member</th><th>Role</th><th>Added</th></tr></thead>
          <tbody>{dashboard.recentMembers.map((member) => <tr key={member.membershipId}>
            <td><span className="edir-dashboard-member-name"><span>#{member.memberNumber}</span>{member.name}</span></td><td>{roleLabel(member.role)}</td><td>{formatDate(member.joinedAt)}</td>
          </tr>)}</tbody>
        </DataTable></div> : <EmptyState title="No members recorded">Members will appear here after registration.</EmptyState>}
      </SectionCard>
    </div>
  </div>;
}
