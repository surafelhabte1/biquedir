import type { MemberPortalDashboard } from "../../../../../packages/contracts/src/platform/member-portal.ts";
import { DataTable, EmptyState, Notice, PageHeader, SectionCard, StatusBadge, SummaryMetric } from "../../components/ui";
import { formatDate } from "../../components/ui/format";
import { MiniMeter, MiniSplit } from "../../components/charts";
import { CHART_COLORS } from "../../components/charts/colors";
import { getLocale } from "../../i18n/server";
import { translator, type Translate } from "../../i18n/translate";
import { dateLocale, type Locale } from "../../i18n/config";

function money(value: string, currency: string) {
  return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(value));
}
function edirMoney(value: string) {
  const amount = Number(value);
  return `ETB ${Number.isFinite(amount) ? new Intl.NumberFormat("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount) : value}`;
}
function meetingDateTime(value: string, locale: Locale) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(dateLocale(locale), { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Africa/Addis_Ababa" }).format(date)
    : locale === "am" ? "ሰዓቱ አይገኝም" : "Time unavailable";
}

export async function MemberDashboard({ dashboard, tenantId }: { dashboard: MemberPortalDashboard; tenantId: string }) {
  const locale = await getLocale();
  const t = translator(locale);
  if (dashboard.product === "EDIR") return <EdirMemberOverview dashboard={dashboard} tenantId={tenantId} t={t} locale={locale} />;
  const active = dashboard.participations.filter((p) => p.status === "ACTIVE");
  const totalPaid = dashboard.contributions.reduce((sum, c) => sum + Number(c.amount), 0);
  const totalDue = dashboard.contributions.filter(c => c.status !== "PAID").reduce((sum, c) => sum + Number(c.amount), 0);
  const currency = dashboard.contributions[0]?.currency ?? "ETB";
  const settledAmount = Math.max(0, totalPaid - totalDue);
  const statusCounts = [
    { label: t("Paid"), value: dashboard.contributions.filter((c) => c.status === "PAID").length, color: CHART_COLORS.blue },
    { label: t("Not yet paid"), value: dashboard.contributions.filter((c) => c.status !== "PAID").length, color: CHART_COLORS.orange },
  ].map((item) => ({ ...item, display: item.value.toLocaleString() }));

  return <div className="ui-workflow member-dashboard member-dashboard--equb">
    <PageHeader title={t("Welcome, {name}", { name: dashboard.personName })} />
    <div className="member-dashboard-metrics">
      <SummaryMetric label="Active positions" value={active.length.toLocaleString()} />
      <SummaryMetric label="Total paid" value={money(String(totalPaid), currency)} />
      <SummaryMetric label="Outstanding" value={money(String(totalDue), currency)} />
    </div>

    <div className="member-dashboard-grid">
      <SectionCard title="My positions">
        {active.length ? <DataTable caption="Positions"><thead><tr><th>{t("Cycle")}</th><th>{t("Position")}</th><th>{t("Payout turn")}</th><th>{t("Status")}</th></tr></thead><tbody>{active.map((item) => <tr key={`${item.cycleName}-${item.positionNumber}`}><td>{item.cycleName}</td><td>{item.positionNumber}</td><td>{item.turnNumber ?? "—"}</td><td><StatusBadge status={item.status} /></td></tr>)}</tbody></DataTable> : <EmptyState title="No active positions" />}
      </SectionCard>
      <SectionCard title="Upcoming contributions">
        {dashboard.contributions.length > 0 && <div className="chart-card-visual overview-chart-stack">
          <MiniMeter value={settledAmount} total={totalPaid} color={CHART_COLORS.blue} label={t("of listed contributions paid · {amount} still to pay", { amount: money(String(totalDue), currency) })} />
          <MiniSplit ariaLabel={t("Contributions by status")} segments={statusCounts} />
        </div>}
        {dashboard.contributions.length ? <DataTable caption="Contributions"><thead><tr><th>{t("Cycle")}</th><th>{t("Due")}</th><th>{t("Amount")}</th><th>{t("Status")}</th></tr></thead><tbody>{dashboard.contributions.slice(0, 10).map((item, index) => <tr key={`${item.cycleName}-${item.dueDate}-${index}`}><td>{item.cycleName}</td><td>{item.dueDate ? formatDate(item.dueDate, t.locale) : "—"}</td><td>{money(item.amount, item.currency)}</td><td><StatusBadge status={item.status} /></td></tr>)}</tbody></DataTable> : <EmptyState title="No contributions scheduled" />}
      </SectionCard>
    </div>
  </div>;
}

function EdirMemberOverview({ dashboard, tenantId, t, locale }: { dashboard: Extract<MemberPortalDashboard, { product: "EDIR" }>; tenantId: string; t: Translate; locale: Locale }) {
  const hasSeparatedFinancialData = dashboard.otherObligationSummary !== undefined
    && dashboard.contributions.every((item) => typeof item.obligationType === "string");
  const otherObligationRecords = hasSeparatedFinancialData
    ? dashboard.contributions
      .filter((item) => item.obligationType !== "REGULAR_CONTRIBUTION")
      .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
      .slice(0, 5)
    : [];
  const contributionSummary = hasSeparatedFinancialData ? dashboard.contributionSummary : [];
  const activeMemberships = dashboard.memberships.filter((item) => item.status === "ACTIVE").length;
  const householdMembers = dashboard.memberships.reduce((total, item) => total + item.familyCount, 0);
  const aliveFamilyMembers = dashboard.memberships.reduce((total, item) => total + item.aliveFamilyCount, 0);
  const deceasedFamilyMembers = dashboard.memberships.reduce((total, item) => total + item.deceasedFamilyCount, 0);
  const openBenefits = dashboard.memberships.reduce((total, item) => total + item.openBenefitCases, 0);
  const benefitCases = dashboard.memberships.flatMap((membership) => (membership.benefitCases ?? []).map((benefitCase) => ({ ...benefitCase, workspaceName: membership.workspaceName })));
  const benefitDetailsAvailable = dashboard.memberships.every((membership) => Array.isArray(membership.benefitCases));
  const openContributions = contributionSummary.reduce((total, item) => total + item.openCount, 0);
  const nextDueDate = contributionSummary.map((item) => item.nextDueDate).filter((value): value is string => !!value).sort()[0];
  const outstandingAmount = contributionSummary.reduce((total, item) => total + (Number(item.outstandingAmount) || 0), 0);
  const paidAmount = contributionSummary.reduce((total, item) => total + (Number(item.paidAmount) || 0), 0);
  const scheduledAmount = contributionSummary.reduce((total, item) => total + (Number(item.scheduledAmount) || 0), 0);
  const openOtherObligations = dashboard.otherObligationSummary?.openCount ?? 0;
  const otherObligationBalance = dashboard.otherObligationSummary?.outstandingAmount ?? "0";

  return <div className="demo-dashboard member-dashboard member-dashboard--edir">
    {!hasSeparatedFinancialData && <Notice tone="error">Contribution and Penalty Fee totals are unavailable from the running API. Restart the API server and refresh this page.</Notice>}
    <section className="member-dashboard-metrics" aria-label={t("My EDIR summary")}>
      <article className="member-dashboard-metric member-dashboard-metric--blue"><span>{t("Active memberships")}</span><strong>{activeMemberships.toLocaleString()}</strong><small>{t("of {count} total", { count: dashboard.memberships.length.toLocaleString() })}</small></article>
      <article className="member-dashboard-metric member-dashboard-metric--violet"><span>{t("Household members")}</span><strong>{householdMembers.toLocaleString()}</strong><small>{t("{alive} alive · {deceased} deceased", { alive: aliveFamilyMembers.toLocaleString(), deceased: deceasedFamilyMembers.toLocaleString() })}</small></article>
      <article className={`member-dashboard-metric ${openContributions ? "member-dashboard-metric--amber" : "member-dashboard-metric--blue"}`}><span>{t("Unpaid contributions")}</span><strong>{edirMoney(String(outstandingAmount))}</strong><small>{t(openContributions === 1 ? "{count} unpaid contribution" : "{count} unpaid contributions", { count: openContributions.toLocaleString() })}</small></article>
      <article className={`member-dashboard-metric ${openOtherObligations ? "member-dashboard-metric--amber" : "member-dashboard-metric--blue"}`}><span>{t("Unpaid Penalty Fees")}</span><strong>{edirMoney(otherObligationBalance)}</strong><small>{t(openOtherObligations === 1 ? "{count} unpaid penalty fee" : "{count} unpaid penalty fees", { count: openOtherObligations.toLocaleString() })}</small></article>
    </section>

    <div className="member-dashboard-grid member-dashboard-grid--overview">
    <SectionCard title="My contribution position" description="Your payment totals and the next scheduled due date.">
      {contributionSummary.length ? <div className="member-contribution-summary">
        <div><span>{t("Total scheduled")}</span><strong>{edirMoney(String(scheduledAmount))}</strong></div>
        <div><span>{t("Paid to date")}</span><strong>{edirMoney(String(paidAmount))}</strong></div>
        <div><span>{t("Unpaid balance")}</span><strong>{edirMoney(String(outstandingAmount))}</strong></div>
        {nextDueDate && <div className="member-contribution-next"><span>{t("Next due date")}</span><strong>{formatDate(nextDueDate, t.locale)}</strong></div>}
      </div> : <EmptyState title="No contributions recorded">Recorded contributions will appear here.</EmptyState>}
    </SectionCard>

    <SectionCard title="Open cases" description="Cases associated with your EDIR memberships.">
      {openBenefits === 0 ? <EmptyState title="No open benefit cases">Any open benefit cases will appear here.</EmptyState> : !benefitDetailsAvailable ? <p className="ui-muted">{t("Case details are unavailable from the running API. Restart the API server and refresh this page.")}</p> : <ul className="member-benefit-list">{benefitCases.map((benefitCase) => {
        const href = `/workspace/${encodeURIComponent(tenantId)}/edir/benefits${benefitCase.eventId ? `?focusEvent=${encodeURIComponent(benefitCase.eventId)}` : ""}`;
        return <li key={benefitCase.caseId}><a href={href}>
          <span className="member-benefit-count" aria-hidden="true">↗</span>
          <span><strong>{benefitCase.subjectName}</strong><small>{benefitCase.workspaceName}  -  {t(benefitCase.benefitType.replaceAll("_", " ").toLowerCase())}  -  {t("Opened {date}", { date: formatDate(benefitCase.openedAt, t.locale) })}</small></span>
        </a></li>;
      })}</ul>}
    </SectionCard>

    <SectionCard title="Upcoming meetings" description="Scheduled meetings you are invited to attend.">
      {dashboard.upcomingMeetings.length ? <ul className="member-upcoming-meetings">{dashboard.upcomingMeetings.map((meeting) => <li key={meeting.meetingId}><a href={`/workspace/${encodeURIComponent(tenantId)}/edir/governance?focusMeeting=${encodeURIComponent(meeting.meetingId)}`}>
        <span className="member-meeting-date" aria-hidden="true">{new Intl.DateTimeFormat(dateLocale(locale), { month: "short", day: "numeric", timeZone: "Africa/Addis_Ababa" }).format(new Date(meeting.scheduledAt))}</span>
        <span className="member-meeting-info"><strong>{meeting.title}</strong><small>{meeting.workspaceName}  -  {t(meeting.meetingType.replaceAll("_", " ").toLowerCase())}</small><small>{meetingDateTime(meeting.scheduledAt, locale)}{meeting.location ? `  -  ${meeting.location}` : ""}</small></span>
      </a></li>)}</ul> : <EmptyState title="No upcoming meetings">Invited meetings will appear here when they are scheduled.</EmptyState>}
    </SectionCard>
    </div>

    {otherObligationRecords.length > 0 && <SectionCard title="My Penalty Fee" description="One-time EDIR fees, such as penalties, donations, and event-related charges.">
      <DataTable caption="My EDIR penalty fees"><thead><tr><th>{t("EDIR")}</th><th>{t("Penalty Fee type")}</th><th>{t("Due date")}</th><th>{t("Amount (ETB)")}</th><th>{t("Payment status")}</th></tr></thead><tbody>{otherObligationRecords.map((item, index) => <tr key={`${item.workspaceName}-${item.dueDate}-${index}`}><td>{item.workspaceName}</td><td>{item.obligationType ? t(item.obligationType.replaceAll("_", " ").toLowerCase()) : ""}</td><td>{formatDate(item.dueDate, t.locale)}</td><td>{edirMoney(item.amount)}</td><td><StatusBadge status={Number(item.outstandingAmount) > 0 ? "SETUP" : "ACTIVE"} label={Number(item.outstandingAmount) > 0 ? "Unpaid" : "Paid"} /></td></tr>)}</tbody></DataTable>
    </SectionCard>}
  </div>;
}
