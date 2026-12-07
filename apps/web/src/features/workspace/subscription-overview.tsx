"use client"; import { useT } from "../../i18n/client"; import { translator, type Translate } from "../../i18n/translate";

import { DataTable, SectionCard, StatusBadge, SummaryMetric } from "../../components/ui";
import { formatEthiopian } from "../../i18n/ethiopian.ts";

type Plan = {
  assignmentId: string;
  tierName: string | null;
  planName: string;
  billingInterval: string;
  billingMode?: "PER_CYCLE" | "PER_ROUND";
  priceEtb: string;
  startedAt: string;
  expiresAt: string | null;
  description: string | null;
  memberLimit: number | null;
  maxPoolEtb: number | null;
  participantLimit: number | null;
  cycleFrequency: string | null;
  maxTenureYears: number | null;
  includedSms: number | null;
  extraSmsPriceEtb: number | null;
  features: Record<string, unknown>;
  includedFeatures: Array<{ key: string; label: string }>;
  installments?: Array<{ installmentId: string; installmentNo: number; amountEtb: string; dueAfterRound: number; dueAt: string | null; status: string; paidAt: string | null; paymentReference: string | null }>;
  usage?: {
    activeMembers?: number;
    memberLimit?: number | null;
    remainingMembers?: number | null;
    activeParticipants?: number;
    participantLimit?: number | null;
    remainingParticipants?: number | null;
    smsUsedThisMonth?: number;
    smsIncluded?: number | null;
    smsRemainingThisMonth?: number | null;
  };
};

export type TenantSubscriptionOverview = {
  tenantId: string;
  product: "EDIR" | "EQUB";
  billingModel: "WORKSPACE" | "PER_CYCLE";
  subscriptions: Array<{
    workspaceId: string;
    workspaceName: string;
    workspaceStatus: string | null;
    cycleId: string | null;
    cycleName: string | null;
    cycleStatus: string | null;
    plan: Plan | null;
  }>;
};

function formatDate(value: string, locale: "en" | "am" = "en") {
  return formatEthiopian(value, locale);
}

function periodProgress(startedAt: string, expiresAt: string | null, t: Translate = translator("en")) {
  const start = new Date(startedAt).getTime();
  const end = expiresAt ? new Date(expiresAt).getTime() : Number.NaN;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const now = Date.now();
  const remainingDays = Math.ceil((end - now) / 86_400_000);
  // Keep the serialized CSS width identical during server and client hydration.
  const percent = Math.round(Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100)) * 10_000) / 10_000;
  const remaining = remainingDays < 0
    ? t(Math.abs(remainingDays) === 1 ? "Expired {count} day ago" : "Expired {count} days ago", { count: Math.abs(remainingDays) })
    : remainingDays === 0 ? t("Expires today") : t(remainingDays === 1 ? "{count} day remaining" : "{count} days remaining", { count: remainingDays });
  return { percent, remaining };
}

function etb(value: number) {
  return `ETB ${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function frequencyLabel(value: string | null) {
  if (value === "MONTHLY_BIWEEKLY") return "Monthly / bi-weekly";
  if (value === "DAILY_WEEKLY") return "Daily / weekly";
  if (value === "CUSTOM") return "Custom intervals";
  return value ?? "-";
}

export function SubscriptionOverview({ initial }: { initial: TenantSubscriptionOverview }) { const t = useT();
  const subscriptions = initial.subscriptions;
  const assignedCount = subscriptions.filter((item) => item.plan).length;
  const unassignedCount = subscriptions.length - assignedCount;
  const hasPlan = assignedCount > 0;
  return (
    <div className={`ui-workflow platform-subscription-overview platform-subscription-overview--${initial.product.toLowerCase()}`}>
      {initial.product === "EQUB" && <div className="platform-subscription-summary" aria-label={t("Cycle subscription summary")}>
        <SummaryMetric label={t("Cycles with a plan")} value={assignedCount} tone="blue" />
        <SummaryMetric label={t("Total cycles")} value={subscriptions.length} tone="green" />
        <SummaryMetric label={t("Cycles without a plan")} value={unassignedCount} tone={unassignedCount ? "amber" : "violet"} />
      </div>}
      <SectionCard title={initial.product === "EQUB" ? t("Cycle subscriptions") : t("Current subscription")}>
        {initial.product === "EQUB" && <p className="platform-subscription-intro">{t("Each EQUB cycle has its own plan and price.")}</p>}
        {!subscriptions.length || !hasPlan ? (
          <div className="platform-subscription-empty">
            <strong>{t("No active subscription plan")}</strong>
            <p className="ui-muted">{t("Contact your platform administrator to assign a plan to this organization.")}</p>
          </div>
        ) : (
          <div className="platform-subscription-list">
            {subscriptions.map((item) => {
              const period = item.plan?.expiresAt ? periodProgress(item.plan.startedAt, item.plan.expiresAt, t) : null;
              return <article className={`platform-subscription-card${item.cycleName ? " platform-subscription-card--equb" : ""}`} key={item.cycleId ?? item.workspaceId}>
                <header>
                  <div>
                    <h3>{item.cycleName ?? item.workspaceName}</h3>
                  </div>
                  <div className="platform-subscription-status">
                    {item.workspaceStatus && <StatusBadge status={item.workspaceStatus} />}
                    {item.cycleStatus && <StatusBadge status={item.cycleStatus} />}
                  </div>
                </header>
                {item.plan ? <>
                  <div className="platform-subscription-plan-heading">
                    <div>
                      <h4>{item.plan.tierName ?? item.plan.planName}</h4>
                      {!item.cycleName && item.plan.tierName && item.plan.tierName !== item.plan.planName && <span className="ui-muted">{item.plan.planName}</span>}
                    </div>
                    <div className="platform-subscription-price">
                      <strong>ETB {Number(item.plan.priceEtb).toLocaleString()}</strong>
                      <span>{item.plan.billingMode === "PER_ROUND" ? t("per round") : item.plan.billingInterval === "PER_CYCLE" ? t("per cycle") : `per ${item.plan.billingInterval.toLowerCase()}`}</span>
                    </div>
                  </div>
                  {item.plan.description && <p className="platform-subscription-description">{item.plan.description}</p>}
                  <dl className="ui-config-grid platform-subscription-details">
                    <div><dt>{t("Assigned on")}</dt><dd>{formatDate(item.plan.startedAt, t.locale)}</dd></div>
                    {initial.product === "EDIR" ? <>
                      <div><dt>{t("Maximum active members")}</dt><dd>{item.plan.memberLimit == null ? t("Unlimited") : item.plan.memberLimit.toLocaleString()}</dd></div>
                      {item.plan.maxTenureYears != null && <div><dt>{t("Maximum EDIR age")}</dt><dd>{t("Up to {count} years", { count: item.plan.maxTenureYears })}</dd></div>}
                      {item.plan.includedSms != null && <div><dt>{t("Included SMS / month")}</dt><dd>{item.plan.includedSms.toLocaleString()}</dd></div>}
                      {item.plan.extraSmsPriceEtb != null && <div><dt>{t("Additional SMS price")}</dt><dd>{etb(item.plan.extraSmsPriceEtb)}</dd></div>}
                    </> : <>
                      <div><dt>{t("Maximum participants")}</dt><dd>{item.plan.participantLimit == null ? t("Unlimited") : item.plan.participantLimit.toLocaleString()}</dd></div>
                      <div><dt>{t("Cycle frequency")}</dt><dd>{t(frequencyLabel(item.plan.cycleFrequency))}</dd></div>
                      <div><dt>{t("Maximum cycle pool")}</dt><dd>{item.plan.maxPoolEtb == null ? t("Unlimited") : etb(item.plan.maxPoolEtb)}</dd></div>
                    </>}
                  </dl>
                  <section className="platform-subscription-usage" aria-label={t("Plan usage")}>
                    <h4>{t("Plan usage")}</h4>
                    {initial.product === "EDIR" ? <>
                      <div className="platform-subscription-usage-row">
                        <div><span>{t("Active members")}</span><strong>{item.plan.usage?.activeMembers?.toLocaleString() ?? "0"} / {item.plan.memberLimit == null ? t("Unlimited") : item.plan.memberLimit.toLocaleString()}</strong></div>
                        {item.plan.memberLimit != null && <small>{item.plan.usage?.remainingMembers?.toLocaleString() ?? "0"} remaining</small>}
                        {item.plan.memberLimit != null && <div className="platform-subscription-meter" role="progressbar" aria-label={t("Active member plan usage")} aria-valuemin={0} aria-valuemax={item.plan.memberLimit} aria-valuenow={Math.min(item.plan.memberLimit, item.plan.usage?.activeMembers ?? 0)}><i style={{ width: `${item.plan.memberLimit > 0 ? Math.min(100, (item.plan.usage?.activeMembers ?? 0) / item.plan.memberLimit * 100) : 0}%` }} /></div>}
                      </div>
                      <div className="platform-subscription-usage-row">
                        <div><span>{t("SMS this month")}</span><strong>{item.plan.includedSms == null ? t("Not included") : `${item.plan.usage?.smsUsedThisMonth?.toLocaleString() ?? "0"} / ${item.plan.includedSms.toLocaleString()}`}</strong></div>
                        {item.plan.includedSms != null && <small>{item.plan.usage?.smsRemainingThisMonth?.toLocaleString() ?? item.plan.includedSms.toLocaleString()} remaining this month</small>}
                        {item.plan.includedSms != null && <div className="platform-subscription-meter" role="progressbar" aria-label={t("SMS plan usage this month")} aria-valuemin={0} aria-valuemax={item.plan.includedSms} aria-valuenow={Math.min(item.plan.includedSms, item.plan.usage?.smsUsedThisMonth ?? 0)}><i style={{ width: `${item.plan.includedSms > 0 ? Math.min(100, (item.plan.usage?.smsUsedThisMonth ?? 0) / item.plan.includedSms * 100) : 0}%` }} /></div>}
                      </div>
                    </> : <div className="platform-subscription-usage-row">
                      <div><span>{t("Active participants")}</span><strong>{item.plan.usage?.activeParticipants?.toLocaleString() ?? "0"} / {item.plan.participantLimit == null ? t("Unlimited") : item.plan.participantLimit.toLocaleString()}</strong></div>
                      {item.plan.participantLimit != null && <small>{item.plan.usage?.remainingParticipants?.toLocaleString() ?? "0"} remaining</small>}
                      {item.plan.participantLimit != null && <div className="platform-subscription-meter" role="progressbar" aria-label={t("Participant plan usage")} aria-valuemin={0} aria-valuemax={item.plan.participantLimit} aria-valuenow={Math.min(item.plan.participantLimit, item.plan.usage?.activeParticipants ?? 0)}><i style={{ width: `${item.plan.participantLimit > 0 ? Math.min(100, (item.plan.usage?.activeParticipants ?? 0) / item.plan.participantLimit * 100) : 0}%` }} /></div>}
                    </div>}
                  </section>
                  {initial.product === "EQUB" && item.plan.billingMode === "PER_ROUND" && <section className="platform-subscription-usage platform-subscription-round-schedule">
                    <h4>{t("Round payment schedule")}</h4>
                    {item.plan.installments?.length ? (() => {
                      const installments = item.plan.installments!;
                      const paidCount = installments.filter((installment) => installment.status === "PAID").length;
                      const progress = Math.round((paidCount / installments.length) * 100);
                      return <>
                        <div className="platform-subscription-round-progress">
                          <span>{t("Paid")}: <strong>{paidCount} / {installments.length}</strong></span>
                          <div role="progressbar" aria-label={t("Round payment progress")} aria-valuemin={0} aria-valuemax={installments.length} aria-valuenow={paidCount}><i style={{ width: `${progress}%` }} /></div>
                        </div>
                        <div className="platform-subscription-round-table-wrap">
                          <DataTable caption={t("Round payment schedule")}>
                            <thead><tr><th scope="col">{t("Payment")}</th><th scope="col">{t("Due")}</th><th scope="col">{t("Amount")}</th><th scope="col">{t("Status")}</th></tr></thead>
                            <tbody>{installments.map((installment) => <tr key={installment.installmentId} data-payment-due={installment.status === "DUE" ? "true" : undefined}>
                              <td><strong>{t("Payment {number}", { number: installment.installmentNo })}</strong></td>
                              <td>{installment.dueAt ? formatDate(installment.dueAt, t.locale) : installment.dueAfterRound > 0 ? t("After draw {number}", { number: installment.dueAfterRound }) : t("Due at cycle request")}</td>
                              <td><strong>{etb(Number(installment.amountEtb))}</strong></td>
                              <td><StatusBadge status={installment.status} /></td>
                            </tr>)}</tbody>
                          </DataTable>
                        </div>
                      </>;
                    })() : <p className="ui-muted">{t("Installments will be shown when the cycle is activated.")}</p>}
                  </section>}
                  <section className="platform-subscription-period" aria-label={t("Subscription period")}>
                    <div><div><span>{t("Subscription period")}</span><strong>{item.plan.expiresAt ? formatDate(item.plan.expiresAt, t.locale) : t("Cycle end date not set")}</strong></div>
                      {item.plan.expiresAt && <small>{period?.remaining}</small>}
                    </div>
                    {item.plan.expiresAt && <div className="platform-subscription-meter platform-subscription-period-meter" role="progressbar" aria-label={t("Subscription period elapsed")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(period?.percent ?? 0)}><i style={{ width: `${period?.percent ?? 0}%` }} /></div>}
                    <small>Started {formatDate(item.plan.startedAt, t.locale)}{item.plan.expiresAt ? ` · Ends ${formatDate(item.plan.expiresAt, t.locale)}` : ""}</small>
                  </section>
                  {item.plan.includedFeatures.length > 0 && <div className="platform-subscription-features">
                    <h4>{t("Plan features")}</h4>
                    <ul>{item.plan.includedFeatures.map(({ key, label }) => (
                      <li key={key}>
                        <span className="platform-subscription-feature-check" aria-hidden="true" />
                        <span>{label}</span>
                      </li>
                    ))}</ul>
                  </div>}
                </> : <div className="platform-subscription-unassigned"><span>{item.cycleName ? t("No plan assigned to this cycle") : t("No plan assigned to this workspace")}</span></div>}
              </article>;
            })}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
