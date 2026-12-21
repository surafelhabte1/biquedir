import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";
import { DataTable, EmptyState, SectionCard } from "../../components/ui";
import { formatDate } from "../../components/ui/format";
import { BarChart, MiniMeter } from "../../components/charts";
import { CHART_COLORS } from "../../components/charts/colors";
import { getLocale } from "../../i18n/server";
import { serverTranslator } from "../../i18n/server";
import { dateLocale, type Locale } from "../../i18n/config";
import { formatEthiopian, ethiopianMonthKeyLabel } from "../../i18n/ethiopian.ts";
import { SmsQuotaBanner } from "../workspace/sms-quota-banner";
import { Countdown } from "../../components/ui/countdown";

function meetingDate(value: string, locale: Locale) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? formatEthiopian(value, locale, "dateTime")
    : locale === "am" ? "አይገኝም" : "Unavailable";
}

function money(value: string) {
  const amount = Number(value);
  return `ETB ${Number.isFinite(amount) ? amount.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"}`;
}

function shortMonth(value: string, locale: Locale) {
  const date = new Date(`${value}-01T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(dateLocale(locale), { month: "short", timeZone: "UTC" }).format(date) : value;
}

const withQuery = (href: string, key: string, value: string) => `${href}${href.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(value)}`;

export async function EdirDashboard({ dashboard, membersHref, contributionsHref, obligationsHref, benefitsHref, governanceHref, subscriptionHref, smsLimitReached = false }: {
  dashboard: EdirContracts.Dashboard;
  membersHref: string;
  contributionsHref: string;
  obligationsHref: string;
  benefitsHref: string;
  governanceHref: string;
  subscriptionHref: string;
  smsLimitReached?: boolean;
}) {
  const locale = await getLocale();
  const t = serverTranslator(locale);
  const days = (count: number) => t(count === 1 ? "{count} day" : "{count} days", { count });
  // Prefer the Ethiopian-calendar year (from Meskerem 1, Ethiopian months); fall back to the
  // Gregorian figures if the running API does not provide them yet.
  const ethiopianYear = dashboard.ethiopianYear;
  const monthlyFinancialTotals = ethiopianYear?.months ?? dashboard.monthlyFinancialTotals ?? [];
  const yearIncome = ethiopianYear?.incomeTotal ?? dashboard.yearIncomeTotal ?? "0";
  const yearExpenses = ethiopianYear?.expenseTotal ?? dashboard.yearExpenseTotal ?? "0";
  const monthLabel = (month: string) => ethiopianYear ? ethiopianMonthKeyLabel(month, locale).split(" ")[0]! : shortMonth(month, locale);
  const availableCapital = (Number(yearIncome) || 0) - (Number(yearExpenses) || 0);
  // Handle an API process that has not yet restarted onto the current dashboard contract.
  const paymentReviewItems = dashboard.paymentReviewItems ?? [];
  const familyRequestItems = dashboard.familyRequestItems ?? [];
  const benefitCaseItems = dashboard.benefitCaseItems ?? [];
  const unpaidObligationItems = dashboard.unpaidObligationItems ?? [];
  const subscriptionExpiry = dashboard.subscriptionExpiry;
  const reminderDays = subscriptionExpiry?.daysRemaining;
  // Day counts are calendar days (Addis), so "0 days" covers all of the last day. Whether
  // the plan has expired is decided by the exact end time, not by the day count.
  const renderedAt = Date.now();
  const expiresAtMs = subscriptionExpiry ? Date.parse(subscriptionExpiry.expiresAt) : Number.NaN;
  const graceEndsAtMs = subscriptionExpiry?.graceEndsAt ? Date.parse(subscriptionExpiry.graceEndsAt) : Number.NaN;
  const planExpired = !Number.isNaN(expiresAtMs) && expiresAtMs <= renderedAt;
  const showExpiryReminder = !planExpired && typeof reminderDays === "number" && reminderDays >= 0 && reminderDays <= 10;
  // Expired but still inside the grace period: the EDIR is read-only and suspension is coming.
  const graceDays = Math.max(subscriptionExpiry?.graceDaysRemaining ?? 0, 0);
  const inGracePeriod = planExpired && !Number.isNaN(graceEndsAtMs) && graceEndsAtMs > renderedAt;
  const addisDate = (value: string) => formatEthiopian(value, locale);
  const attentionCards = [
    { label: "Payments awaiting review", count: dashboard.pendingPaymentReviews, tone: "blue", href: contributionsHref, items: paymentReviewItems.map((item) => {
      const registerHref = item.type === "REGULAR_CONTRIBUTION" ? contributionsHref : obligationsHref;
      return { key: item.requestId, title: `#${item.memberNumber} ${item.memberName}`, detail: `${t(item.type.replaceAll("_", " "))}  -  ${money(item.amount)}  -  ${t("Submitted {date}", { date: formatDate(item.submittedAt, t.locale) })}`, href: withQuery(registerHref, "focusPaymentRequest", item.requestId) };
    }) },
    { label: "Family requests awaiting review", count: dashboard.pendingFamilyRequests, tone: "violet", href: membersHref, items: familyRequestItems.map((item) => ({ key: item.requestId, title: `#${item.memberNumber} ${item.memberName}`, detail: `${item.relatedPersonName}  -  ${t(item.relationshipType.toLowerCase())}  -  ${t("Submitted {date}", { date: formatDate(item.submittedAt, t.locale) })}`, href: withQuery(withQuery(membersHref, "focusMembership", item.membershipId), "focusFamilyRequest", item.requestId) })) },
    { label: "Open cases", count: dashboard.openBenefitCases, tone: "green", href: benefitsHref, items: benefitCaseItems.map((item) => ({ key: item.caseId, title: `#${item.memberNumber} ${item.memberName}`, detail: `${item.subjectName}  -  ${t(item.benefitType.replaceAll("_", " "))}  -  ${t("Opened {date}", { date: formatDate(item.openedAt, t.locale) })}`, href: item.eventId ? withQuery(benefitsHref, "focusEvent", item.eventId) : benefitsHref })) },
    { label: "Unpaid Penalty Fees", count: dashboard.openObligations, tone: "amber", href: obligationsHref, items: unpaidObligationItems.map((item) => ({ key: item.obligationId, title: `#${item.memberNumber} ${item.memberName}`, detail: `${t(item.type.replaceAll("_", " "))}  -  ${money(item.amount)}  -  ${t("Due {date}", { date: formatDate(item.dueDate, t.locale) })}`, href: withQuery(obligationsHref, "focusObligation", item.obligationId) })) },
  ];

  const chronologicalMonths = [...monthlyFinancialTotals].reverse();
  const collection = ethiopianYear?.collection ?? dashboard.collectionYearToDate;
  const metrics = [
    { label: "Active members", value: dashboard.activeMembers, hint: t("{count} inactive", { count: dashboard.inactiveMembers.toLocaleString() }), tone: "blue" },
    { label: "Family requests to review", value: dashboard.pendingFamilyRequests, hint: t("Awaiting your decision"), tone: "violet" },
    { label: "Unpaid Penalty Fees", value: dashboard.openObligations, hint: t("{amount} outstanding", { amount: money(dashboard.outstandingAmount) }), tone: "amber" },
    { label: "Payments to review", value: dashboard.pendingPaymentReviews, hint: t("Member submissions"), tone: "blue" },
    { label: "Open cases", value: dashboard.openBenefitCases, hint: t("Awaiting follow-up"), tone: "green" },
  ];

  return <div className="demo-dashboard edir-live-dashboard">
    {inGracePeriod && subscriptionExpiry && <aside className="edir-subscription-expiry-reminder edir-subscription-expiry-reminder--overdue" role="alert">
      <div><strong>{t("Pay for your next subscription")}</strong><span>{t("Your EDIR plan expired on {expired}. The EDIR is read-only and will be suspended in {days} ({suspended}). After that, officers and members cannot sign in until the plan is renewed.", { expired: addisDate(subscriptionExpiry.expiresAt), days: days(graceDays), suspended: addisDate(subscriptionExpiry.graceEndsAt) })}</span></div>
      {subscriptionExpiry.graceEndsAt && <Countdown target={subscriptionExpiry.graceEndsAt} label={t("Time left before suspension")} />}
      <a href={subscriptionHref}>{t("View subscription")}</a>
    </aside>}
    {showExpiryReminder && subscriptionExpiry && <aside className="edir-subscription-expiry-reminder edir-subscription-expiry-reminder--soon" role="status">
      <div><strong>{t("EDIR plan expires in {days}", { days: days(reminderDays) })}</strong><span>{t("Plan period ends {date}.", { date: addisDate(subscriptionExpiry.expiresAt) })}</span></div>
      <Countdown tone="warning" target={subscriptionExpiry.expiresAt} label={t("Time left before the plan expires")} />
      <a href={subscriptionHref}>{t("View subscription")}</a>
    </aside>}
    <section className="member-dashboard-metrics edir-dashboard-metrics" aria-label={t("EDIR summary")}>
      {metrics.map((metric) => <article className={`member-dashboard-metric member-dashboard-metric--${metric.tone}`} key={metric.label}>
        <span>{t(metric.label)}</span>
        <strong>{metric.value.toLocaleString()}</strong>
        <small>{metric.hint}</small>
      </article>)}
    </section>

    {smsLimitReached && <SmsQuotaBanner href={subscriptionHref} />}

    <section className="edir-dashboard-attention-section" aria-label={t("Needs attention")}>
      <div className="edir-dashboard-attention-grid">
        {attentionCards.map((card) => <SectionCard title={card.label} key={card.label} actions={<span className={`edir-dashboard-card-count edir-dashboard-card-count--${card.tone}`}>{card.count.toLocaleString()}</span>}>
          {card.items.length ? <ul className="edir-dashboard-record-list">{card.items.map((item) => <li key={item.key}><a href={item.href}><span className="edir-dashboard-record-title">{item.title}</span><span className="edir-dashboard-record-detail">{item.detail}</span><span className="edir-dashboard-record-arrow" aria-hidden="true">→</span></a></li>)}</ul> : card.count > 0 ? <p className="ui-muted edir-dashboard-clear">{t("Record details are unavailable. Restart the API server and refresh this page.")}</p> : <p className="edir-dashboard-empty"><span aria-hidden="true">✓</span> {t("Nothing needs attention")}</p>}
          {card.count > 0 && <a className="edir-dashboard-card-link" href={card.href}>{t("View all")} <span aria-hidden="true">→</span></a>}
        </SectionCard>)}
      </div>
    </section>

    <div className="edir-dashboard-lower-grid edir-dashboard-lower-grid--cashflow">
    <SectionCard title="Monthly cash flow">
      <div className="edir-financial-chart-summary">
        <div className="edir-financial-year-totals">
          <div className="edir-financial-year-total edir-financial-year-total--income"><span>{t("Year income")}</span><strong>{money(yearIncome)}</strong></div>
          <div className="edir-financial-year-total edir-financial-year-total--expense"><span>{t("Year expenses")}</span><strong>{money(yearExpenses)}</strong></div>
          <div className={`edir-financial-year-total edir-financial-year-total--capital${availableCapital < 0 ? " is-negative" : ""}`}><span>{t("Available capital (year to date)")}</span><strong>{money(availableCapital.toFixed(2))}</strong></div>
        </div>
      </div>
      {collection && Number(collection.contributionExpected) > 0 && <div className="chart-card-visual"><MiniMeter value={Number(collection.contributionCollected)} total={Number(collection.contributionExpected)} color={CHART_COLORS.blue} label={t("of regular contributions due this year collected ({collected} of {expected})", { collected: money(collection.contributionCollected), expected: money(collection.contributionExpected) })} /></div>}
      {chronologicalMonths.length ? <div className="edir-financial-trend"><BarChart
        ariaLabel={t("Monthly income and expenses this year")}
        categories={chronologicalMonths.map((item) => monthLabel(item.month))}
        series={[
          { label: t("Income"), color: CHART_COLORS.green, values: chronologicalMonths.map((item) => Number(item.income) || 0), displays: chronologicalMonths.map((item) => money(item.income)) },
          { label: t("Expenses"), color: CHART_COLORS.red, values: chronologicalMonths.map((item) => Number(item.expenses) || 0), displays: chronologicalMonths.map((item) => money(item.expenses)) },
        ]}
        height={240}
        showValues
      /></div> : <EmptyState title="No financial records">Monthly income and expenses will appear here when recorded.</EmptyState>}
    </SectionCard>

      <SectionCard title="Upcoming meetings" description="The next scheduled meetings for this EDIR." actions={<a className="edir-dashboard-link" href={governanceHref}>{t("View schedule")} <span aria-hidden="true">→</span></a>}>
        {dashboard.upcomingMeetings.length ? <DataTable caption="Upcoming EDIR meetings">
          <thead><tr><th>{t("Meeting")}</th><th>{t("Type")}</th><th>{t("Scheduled")}</th></tr></thead>
          <tbody>{dashboard.upcomingMeetings.map((meeting) => <tr key={meeting.meetingId}>
            <td>{meeting.title}</td><td>{t(meeting.meetingType.replaceAll("_", " ").toLowerCase())}</td><td>{meetingDate(meeting.scheduledAt, locale)}</td>
          </tr>)}</tbody>
        </DataTable> : <EmptyState title="No upcoming meetings">Scheduled meetings will appear here.</EmptyState>}
      </SectionCard>
    </div>

  </div>;
}
