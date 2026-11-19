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

function financialMonth(value: string) {
  const date = new Date(`${value}-01T00:00:00.000Z`);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(date)
    : value;
}

const roleLabel = (role: string) => role === "MEMBER" ? "Member" : role.charAt(0) + role.slice(1).toLowerCase();
const withQuery = (href: string, key: string, value: string) => `${href}${href.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(value)}`;

export function EdirDashboard({ dashboard, membersHref, contributionsHref, obligationsHref, benefitsHref, governanceHref, subscriptionHref }: {
  dashboard: EdirContracts.Dashboard;
  membersHref: string;
  contributionsHref: string;
  obligationsHref: string;
  benefitsHref: string;
  governanceHref: string;
  subscriptionHref: string;
}) {
  const monthlyFinancialTotals = dashboard.monthlyFinancialTotals ?? [];
  const largestMonthlyTotal = Math.max(1, ...monthlyFinancialTotals.flatMap((item) => [Number(item.income) || 0, Number(item.expenses) || 0]));
  const availableCapital = (Number(dashboard.yearIncomeTotal) || 0) - (Number(dashboard.yearExpenseTotal) || 0);
  // Handle an API process that has not yet restarted onto the current dashboard contract.
  const paymentReviewItems = dashboard.paymentReviewItems ?? [];
  const familyRequestItems = dashboard.familyRequestItems ?? [];
  const benefitCaseItems = dashboard.benefitCaseItems ?? [];
  const unpaidObligationItems = dashboard.unpaidObligationItems ?? [];
  const subscriptionExpiry = dashboard.subscriptionExpiry;
  const reminderDays = subscriptionExpiry?.daysRemaining;
  const showExpiryReminder = typeof reminderDays === "number" && reminderDays >= 0 && reminderDays <= 10;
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

    {showExpiryReminder && subscriptionExpiry && <aside className="edir-subscription-expiry-reminder" role="status">
      <div><strong>EDIR plan expires in {reminderDays} {reminderDays === 1 ? "day" : "days"}</strong><span>Plan period ends {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "Africa/Addis_Ababa" }).format(new Date(subscriptionExpiry.expiresAt))}.</span></div>
      <a href={subscriptionHref}>View subscription</a>
    </aside>}

    <section className="edir-dashboard-attention-section" aria-label="Needs attention">
      <div className="edir-dashboard-attention-grid">
        {attentionCards.map((card) => <SectionCard title={card.label} key={card.label} actions={<span className={`edir-dashboard-card-count edir-dashboard-card-count--${card.tone}`}>{card.count.toLocaleString()}</span>}>
          {card.items.length ? <ul className="edir-dashboard-record-list">{card.items.map((item) => <li key={item.key}><a href={item.href}><span className="edir-dashboard-record-title">{item.title}</span><span className="edir-dashboard-record-detail">{item.detail}</span><span className="edir-dashboard-record-arrow" aria-hidden="true">→</span></a></li>)}</ul> : card.count > 0 ? <p className="ui-muted edir-dashboard-clear">Record details are unavailable. Restart the API server and refresh this page.</p> : <p className="edir-dashboard-empty"><span aria-hidden="true">✓</span> Nothing needs attention</p>}
          {card.count > 0 && <a className="edir-dashboard-card-link" href={card.href}>View all <span aria-hidden="true">→</span></a>}
        </SectionCard>)}
      </div>
    </section>

    <SectionCard title="Monthly cash flow">
      <div className="edir-financial-chart-summary">
        <div className="edir-financial-year-totals">
          <div className="edir-financial-year-total edir-financial-year-total--income"><span>Year income</span><strong>{money(dashboard.yearIncomeTotal ?? "0")}</strong></div>
          <div className="edir-financial-year-total edir-financial-year-total--expense"><span>Year expenses</span><strong>{money(dashboard.yearExpenseTotal ?? "0")}</strong></div>
          <div className={`edir-financial-year-total edir-financial-year-total--capital${availableCapital < 0 ? " is-negative" : ""}`}><span>Available capital (year to date)</span><strong>{money(availableCapital.toFixed(2))}</strong></div>
        </div>
      </div>
      {monthlyFinancialTotals.length ? <div className="edir-financial-chart-grid" role="list" aria-label="Monthly income and expenses">
        {monthlyFinancialTotals.map((item) => {
          const income = Number(item.income) || 0;
          const expenses = Number(item.expenses) || 0;
          const incomeFill = income === 0 ? 0 : Math.max(2, income / largestMonthlyTotal * 100);
          const expenseFill = expenses === 0 ? 0 : Math.max(2, expenses / largestMonthlyTotal * 100);
          return <article className="edir-financial-month-card" role="listitem" key={item.month} aria-label={`${financialMonth(item.month)}: income ${money(item.income)}, expenses ${money(item.expenses)}`}>
            <h3>{financialMonth(item.month)}</h3>
            <div className="edir-financial-series-row"><span>Income</span><div className="edir-financial-series-track" aria-hidden="true"><i className="edir-financial-series-bar edir-financial-series-bar--income" style={{ width: `${incomeFill}%` }} /></div><strong>{money(item.income)}</strong></div>
            <div className="edir-financial-series-row"><span>Expenses</span><div className="edir-financial-series-track" aria-hidden="true"><i className="edir-financial-series-bar edir-financial-series-bar--expense" style={{ width: `${expenseFill}%` }} /></div><strong>{money(item.expenses)}</strong></div>
          </article>;
        })}
      </div> : <EmptyState title="No financial records">Monthly income and expenses will appear here when recorded.</EmptyState>}
    </SectionCard>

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
