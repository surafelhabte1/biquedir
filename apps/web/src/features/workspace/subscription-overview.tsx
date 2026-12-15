"use client"; import { useEffect, useState, type FormEvent } from "react"; import { useT } from "../../i18n/client"; import { translator, type Translate } from "../../i18n/translate";

import { Button, DataTable, EvidenceUpload, Field, Input, Notice, SectionCard, Select, StatusBadge, Toast } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { evidenceHint, isTransfer, paymentMethodOptions } from "../../lib/payment-methods";
import { billingPeriodUnit, includedSmsLabel } from "../../lib/billing-interval";

/** SMS allowance wording: per calendar month on monthly plans, otherwise the whole subscription period. */
function smsPeriodText(interval: string) {
  switch (interval) {
    case "YEARLY": return { used: "SMS this subscription year", remaining: "remaining this subscription year", meter: "SMS plan usage this subscription year" };
    case "SEMI_ANNUAL": return { used: "SMS this 6-month period", remaining: "remaining this 6-month period", meter: "SMS plan usage this 6-month period" };
    case "QUARTERLY": return { used: "SMS this 3-month period", remaining: "remaining this 3-month period", meter: "SMS plan usage this 3-month period" };
    default: return { used: "SMS this month", remaining: "remaining this month", meter: "SMS plan usage this month" };
  }
}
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
  additionalMemberPriceEtb: number | null;
  additionalParticipantPriceEtb: number | null;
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
    smsUsedThisPeriod?: number;
    smsIncluded?: number | null;
    smsRemainingThisPeriod?: number | null;
    smsPeriod?: "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "YEARLY";
    smsUsedThisCycle?: number;
    smsRemainingThisCycle?: number | null;
  };
};

type SubscriptionRequestStatus = {
  requestId: string;
  requestType: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  amountEtb: string;
  submittedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  memberCapacityAdded: number;
  participantCapacityAdded: number;
  smsCapacityAdded: number;
};

export type TenantSubscriptionOverview = {
  tenantId: string;
  asOf: string;
  product: "EDIR" | "EQUB";
  billingModel: "WORKSPACE" | "PER_CYCLE";
  subscriptions: Array<{
    workspaceId: string;
    workspaceName: string;
    workspaceStatus: string | null;
    cycleId: string | null;
    cycleName: string | null;
    cycleStatus: string | null;
    requestHistory?: SubscriptionRequestStatus[];
    /** EDIR only: whether the current plan can be renewed now, and at what price. */
    renewal?: { available: boolean; planId: string | null; amountEtb: string | null; reason: string | null };
    plan: Plan | null;
  }>;
};

function formatDate(value: string, locale: "en" | "am" = "en") {
  return formatEthiopian(value, locale);
}

function periodProgress(startedAt: string, expiresAt: string | null, nowValue: string, t: Translate = translator("en")) {
  const start = new Date(startedAt).getTime();
  const end = expiresAt ? new Date(expiresAt).getTime() : Number.NaN;
  const now = new Date(nowValue).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(now) || end <= start) return null;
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

function todayInEthiopia() {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Africa/Addis_Ababa", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (key: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === key)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function frequencyLabel(value: string | null) {
  if (value === "MONTHLY_BIWEEKLY") return "Monthly / bi-weekly";
  if (value === "DAILY_WEEKLY") return "Daily / weekly";
  if (value === "CUSTOM") return "Custom intervals";
  return value ?? "-";
}

export function SubscriptionOverview({ initial }: { initial: TenantSubscriptionOverview }) { const t = useT();
  const [overview, setOverview] = useState(initial);
  const workspaceScope = [...new Set(initial.subscriptions.map((item) => item.workspaceId))];
  const [renewTarget, setRenewTarget] = useState<{ workspaceId: string; workspaceName: string; planId: string; planName: string; amountEtb: string } | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [evidenceFileId, setEvidenceFileId] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const loadLatest = async (isActive: () => boolean = () => true) => {
    const query = new URLSearchParams({ product: initial.product });
    if (workspaceScope.length === 1) query.set("workspaceId", workspaceScope[0]!);
    try {
      const response = await fetch(`/api/platform/tenants/${encodeURIComponent(initial.tenantId)}/subscription?${query}`, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) return;
      const latest = await response.json() as TenantSubscriptionOverview;
      if (isActive()) setOverview(latest);
    } catch {
      // Retain the server-rendered data if the API is temporarily unavailable.
    }
  };
  const closeRenew = () => { if (!busy) { setRenewTarget(null); setError(""); } };
  const submitRenewal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!renewTarget || busy) return;
    setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const paymentReference = String(form.get("paymentReference") ?? "").trim();
    const note = String(form.get("note") ?? "").trim();
    try {
      const response = await fetch(`/api/platform/tenants/${encodeURIComponent(overview.tenantId)}/subscription/requests`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productCode: "EDIR", requestType: "RENEWAL", workspaceId: renewTarget.workspaceId, planId: renewTarget.planId,
          billingMode: "PER_CYCLE", memberCapacityAdded: 0, participantCapacityAdded: 0, smsCapacityAdded: 0,
          paymentMethod,
          paymentDate: String(form.get("paymentDate") ?? ""),
          ...(paymentReference ? { paymentReference } : {}),
          ...(evidenceFileId ? { evidenceFileId } : {}),
          ...(note ? { note } : {}),
        }),
      });
      const payload = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(payload?.message || "Could not submit the renewal request.");
      setRenewTarget(null); setEvidenceFileId(undefined); setPaymentMethod("CASH");
      setToast(t("Renewal request submitted for platform review."));
      await loadLatest();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not submit the renewal request."); }
    finally { setBusy(false); }
  };
  useEffect(() => { setOverview(initial); }, [initial]);
  useEffect(() => {
    let active = true;
    const refresh = () => loadLatest(() => active);
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    const timer = window.setInterval(refreshWhenVisible, 20_000);
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [initial.product, initial.tenantId, workspaceScope.join(",")]);
  const subscriptions = overview.subscriptions;
  return (
    <div className={`ui-workflow platform-subscription-overview platform-subscription-overview--${overview.product.toLowerCase()}`}>
      <SectionCard title={overview.product === "EQUB" ? t("Cycle subscriptions") : t("Current subscription")}>
        {overview.product === "EQUB" && <p className="platform-subscription-intro">{t("Each EQUB cycle has its own plan and price.")}</p>}
        {!subscriptions.length ? (
          <div className="platform-subscription-empty">
            <strong>{t("No active subscription plan")}</strong>
            <p className="ui-muted">{t("Contact your platform administrator to assign a plan to this organization.")}</p>
          </div>
        ) : (
          <div className="platform-subscription-list">
            {subscriptions.map((item) => {
              const period = item.plan?.expiresAt ? periodProgress(item.plan.startedAt, item.plan.expiresAt, overview.asOf, t) : null;
              const planQuery = new URLSearchParams();
              if (overview.product === "EDIR") planQuery.set("edir", item.workspaceId);
              else {
                planQuery.set("equb", item.workspaceId);
                if (item.cycleId) planQuery.set("cycle", item.cycleId);
              }
              const availablePlansHref = `/workspace/${encodeURIComponent(overview.tenantId)}/${overview.product.toLocaleLowerCase()}/subscription/available-plans?${planQuery.toString()}`;
              return <article className={`platform-subscription-card${item.cycleName ? " platform-subscription-card--equb" : ""}`} key={item.cycleId ?? item.workspaceId}>
                <header>
                  <div>
                    <h3>{item.cycleName ?? item.workspaceName}</h3>
                  </div>
                  <div className="platform-subscription-card-actions">
                    {overview.product === "EDIR" && item.plan && item.renewal && (() => {
                      const renewal = item.renewal;
                      const pending = item.requestHistory?.some((request) => request.status === "PENDING") ?? false;
                      const hint = pending ? t("A subscription request is already awaiting review.") : renewal.available ? undefined : renewal.reason ? t(renewal.reason) : undefined;
                      return <Button type="button" disabled={!renewal.available || pending} title={hint} onClick={() => {
                        if (!renewal.planId || !renewal.amountEtb || !item.plan) return;
                        setRenewTarget({ workspaceId: item.workspaceId, workspaceName: item.workspaceName, planId: renewal.planId, planName: item.plan.tierName ?? item.plan.planName, amountEtb: renewal.amountEtb });
                        setPaymentMethod("CASH"); setEvidenceFileId(undefined); setError("");
                      }}>{t("Renew plan")}</Button>;
                    })()}
                    <a className="ui-button ui-button--secondary" href={availablePlansHref}>{t("Available plans")}</a>
                    <div className="platform-subscription-status">
                      {item.workspaceStatus && <StatusBadge status={item.workspaceStatus} />}
                      {item.cycleStatus && <StatusBadge status={item.cycleStatus} />}
                    </div>
                  </div>
                </header>
                {!!item.requestHistory?.length && <details className="platform-subscription-request-history">
                  <summary><h4>{t("Subscription request status")}</h4><span className="platform-subscription-request-count">{item.requestHistory.length.toLocaleString()}</span></summary>
                  <ul>
                    {item.requestHistory.map((request) => <li key={request.requestId}>
                      <div>
                        <StatusBadge status={request.status} label={request.status === "PENDING" ? t("Waiting for approval") : undefined} />
                        <strong>{t(request.requestType === "CAPACITY_ADDON" ? "Capacity increase" : request.requestType === "RENEWAL" ? "Plan renewal" : "Plan request")}</strong>
                        {request.requestType === "CAPACITY_ADDON" && <span>{[
                          request.memberCapacityAdded > 0 ? t("Members +{count}", { count: request.memberCapacityAdded }) : null,
                          request.participantCapacityAdded > 0 ? t("Participants +{count}", { count: request.participantCapacityAdded }) : null,
                          request.smsCapacityAdded > 0 ? t("SMS +{count}", { count: request.smsCapacityAdded }) : null,
                        ].filter((value): value is string => value !== null).join(" · ")}</span>}
                        <span>{t("Payment amount")}: {etb(Number(request.amountEtb))}</span>
                      </div>
                      <small>{t("Submitted")}: {formatDate(request.submittedAt, t.locale)}{request.reviewedAt ? ` · ${t("Reviewed at")}: ${formatDate(request.reviewedAt, t.locale)}` : ""}</small>
                      {request.reviewNote && <small>{t("Review note")}: {request.reviewNote}</small>}
                    </li>)}
                  </ul>
                </details>}
                {item.plan ? <>
                  <div className="platform-subscription-plan-heading">
                    <div>
                      <h4>{item.plan.tierName ?? item.plan.planName}</h4>
                      {!item.cycleName && item.plan.tierName && item.plan.tierName !== item.plan.planName && <span className="ui-muted">{item.plan.planName}</span>}
                    </div>
                    <div className="platform-subscription-price">
                      <strong>ETB {Number(item.plan.priceEtb).toLocaleString()}</strong>
                      <span>{item.plan.billingMode === "PER_ROUND" ? t("per round") : item.plan.billingInterval === "PER_CYCLE" ? t("per cycle") : t("per {interval}", { interval: t(billingPeriodUnit(item.plan.billingInterval)) })}</span>
                    </div>
                  </div>
                  {item.plan.description && <p className="platform-subscription-description">{item.plan.description}</p>}
                  <dl className="ui-config-grid platform-subscription-details">
                    <div><dt>{t("Assigned on")}</dt><dd>{formatDate(item.plan.startedAt, t.locale)}</dd></div>
                    {overview.product === "EDIR" ? <>
                      <div><dt>{t("Maximum active members")}</dt><dd>{item.plan.memberLimit == null ? t("Unlimited") : item.plan.memberLimit.toLocaleString()}</dd></div>
                      {item.plan.maxTenureYears != null && <div><dt>{t("Maximum EDIR age")}</dt><dd>{t("Up to {count} years", { count: item.plan.maxTenureYears })}</dd></div>}
                      <div><dt>{t(includedSmsLabel(item.plan.billingInterval))}</dt><dd>{item.plan.includedSms == null ? t("Unlimited") : item.plan.includedSms.toLocaleString()}</dd></div>
                    </> : <>
                      <div><dt>{t("Maximum participants")}</dt><dd>{item.plan.participantLimit == null ? t("Unlimited") : item.plan.participantLimit.toLocaleString()}</dd></div>
                      <div><dt>{t("Cycle frequency")}</dt><dd>{t(frequencyLabel(item.plan.cycleFrequency))}</dd></div>
                      <div><dt>{t("Maximum cycle pool")}</dt><dd>{item.plan.maxPoolEtb == null ? t("Unlimited") : etb(item.plan.maxPoolEtb)}</dd></div>
                      <div><dt>{t("Included SMS / cycle")}</dt><dd>{item.plan.includedSms == null ? t("Unlimited") : item.plan.includedSms.toLocaleString()}</dd></div>
                    </>}
                  </dl>
                  <section className="platform-subscription-usage" aria-label={t("Plan usage")}>
                    <h4>{t("Plan usage")}</h4>
                    {overview.product === "EDIR" ? <>
                      <div className="platform-subscription-usage-row">
                        <div><span>{t("Active members")}</span><strong>{item.plan.usage?.activeMembers?.toLocaleString() ?? "0"} / {item.plan.memberLimit == null ? t("Unlimited") : item.plan.memberLimit.toLocaleString()}</strong></div>
                        {item.plan.memberLimit != null && <small>{item.plan.usage?.remainingMembers?.toLocaleString() ?? "0"} remaining</small>}
                        {item.plan.memberLimit != null && <div className="platform-subscription-meter" role="progressbar" aria-label={t("Active member plan usage")} aria-valuemin={0} aria-valuemax={item.plan.memberLimit} aria-valuenow={Math.min(item.plan.memberLimit, item.plan.usage?.activeMembers ?? 0)}><i style={{ width: `${item.plan.memberLimit > 0 ? Math.min(100, (item.plan.usage?.activeMembers ?? 0) / item.plan.memberLimit * 100) : 0}%` }} /></div>}
                      </div>
                      <div className="platform-subscription-usage-row">
                        <div><span>{t(smsPeriodText(item.plan.billingInterval).used)}</span><strong>{item.plan.includedSms == null ? t("Unlimited") : `${item.plan.usage?.smsUsedThisPeriod?.toLocaleString() ?? "0"} / ${item.plan.includedSms.toLocaleString()}`}</strong></div>
                        {item.plan.includedSms != null && <small>{item.plan.usage?.smsRemainingThisPeriod?.toLocaleString() ?? item.plan.includedSms.toLocaleString()} {t(smsPeriodText(item.plan.billingInterval).remaining)}</small>}
                        {item.plan.includedSms != null && <div className="platform-subscription-meter" role="progressbar" aria-label={t(smsPeriodText(item.plan.billingInterval).meter)} aria-valuemin={0} aria-valuemax={item.plan.includedSms} aria-valuenow={Math.min(item.plan.includedSms, item.plan.usage?.smsUsedThisPeriod ?? 0)}><i style={{ width: `${item.plan.includedSms > 0 ? Math.min(100, (item.plan.usage?.smsUsedThisPeriod ?? 0) / item.plan.includedSms * 100) : 0}%` }} /></div>}
                      </div>
                    </> : <div className="platform-subscription-usage-row">
                      <div><span>{t("Active participants")}</span><strong>{item.plan.usage?.activeParticipants?.toLocaleString() ?? "0"} / {item.plan.participantLimit == null ? t("Unlimited") : item.plan.participantLimit.toLocaleString()}</strong></div>
                      {item.plan.participantLimit != null && <small>{item.plan.usage?.remainingParticipants?.toLocaleString() ?? "0"} remaining</small>}
                      {item.plan.participantLimit != null && <div className="platform-subscription-meter" role="progressbar" aria-label={t("Participant plan usage")} aria-valuemin={0} aria-valuemax={item.plan.participantLimit} aria-valuenow={Math.min(item.plan.participantLimit, item.plan.usage?.activeParticipants ?? 0)}><i style={{ width: `${item.plan.participantLimit > 0 ? Math.min(100, (item.plan.usage?.activeParticipants ?? 0) / item.plan.participantLimit * 100) : 0}%` }} /></div>}
                    </div>}
                    {overview.product === "EQUB" && item.plan.includedSms != null && <div className="platform-subscription-usage-row">
                      <div><span>{t("SMS this cycle")}</span><strong>{item.plan.usage?.smsUsedThisCycle?.toLocaleString() ?? "0"} / {item.plan.includedSms.toLocaleString()}</strong></div>
                      <small>{item.plan.usage?.smsRemainingThisCycle?.toLocaleString() ?? item.plan.includedSms.toLocaleString()} remaining this cycle</small>
                      <div className="platform-subscription-meter" role="progressbar" aria-label={t("SMS plan usage this cycle")} aria-valuemin={0} aria-valuemax={item.plan.includedSms} aria-valuenow={Math.min(item.plan.includedSms, item.plan.usage?.smsUsedThisCycle ?? 0)}><i style={{ width: `${item.plan.includedSms > 0 ? Math.min(100, (item.plan.usage?.smsUsedThisCycle ?? 0) / item.plan.includedSms * 100) : 0}%` }} /></div>
                    </div>}
                  </section>
                  {overview.product === "EQUB" && item.plan.billingMode === "PER_ROUND" && <section className="platform-subscription-usage platform-subscription-round-schedule">
                    <h4>{t("Round payment schedule")}</h4>
                    {item.plan.installments?.length ? (() => {
                      const installments = item.plan.installments!;
                      const paidCount = installments.filter((installment) => installment.status === "PAID").length;
                      const coveredCount = installments.filter((installment) => installment.status === "COVERED").length;
                      const resolvedCount = paidCount + coveredCount;
                      const progress = Math.round((resolvedCount / installments.length) * 100);
                      const scheduledTotalCents = installments.reduce((sum, installment) => sum + Math.round(Number(installment.amountEtb) * 100), 0);
                      const planPriceCents = Math.round(Number(item.plan.priceEtb) * 100);
                      const scheduledTotal = scheduledTotalCents / 100;
                      const planPrice = planPriceCents / 100;
                      const roundingDifference = (scheduledTotalCents - planPriceCents) / 100;
                      return <>
                        <div className="platform-subscription-round-progress">
                          <span>{t("Payments resolved")}: <strong>{resolvedCount} / {installments.length}</strong></span>
                          <div role="progressbar" aria-label={t("Round payment progress")} aria-valuemin={0} aria-valuemax={installments.length} aria-valuenow={resolvedCount}><i style={{ width: `${progress}%` }} /></div>
                          <small>{t("Approved payments: {paid} · Covered by approved balance: {covered}", { paid: paidCount, covered: coveredCount })}</small>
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
                        <p className="ui-muted" style={{ margin: "0.75rem 0 0" }}>
                          {t("Plan price: {price} · Scheduled total: {total}", { price: etb(planPrice), total: etb(scheduledTotal) })}
                          {roundingDifference !== 0 && <> · {t("Whole-ETB rounding difference: {difference}", { difference: `${roundingDifference > 0 ? "+" : "−"}${etb(Math.abs(roundingDifference))}` })}</>}
                        </p>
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
      {renewTarget && <Dialog title={t("Renew {plan}", { plan: renewTarget.planName })} description={t("Submit payment details for platform review. The plan is renewed for one more period after approval.")} busy={busy} onClose={closeRenew}>
        <form className="ui-form" onSubmit={submitRenewal}>
          {error && <Notice tone="error">{t(error)}</Notice>}
          <div className="available-plan-payment-amount"><span>{t("Payment amount")}</span><strong>{etb(Number(renewTarget.amountEtb))}</strong></div>
          <div className="ui-form-grid">
            <Field id="subscription-renewal-payment-method" label={t("Payment method")} required><Select value={paymentMethod} onChange={(event) => { setPaymentMethod(event.target.value); setEvidenceFileId(undefined); }} disabled={busy}>{paymentMethodOptions.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}</Select></Field>
            <Field id="subscription-renewal-payment-date" label={t("Payment date")} required><Input name="paymentDate" type="date" defaultValue={todayInEthiopia()} required disabled={busy} /></Field>
          </div>
          {isTransfer(paymentMethod) && <div className="ui-form-grid">
            <Field id="subscription-renewal-payment-reference" label={t("Transaction ID")}><Input name="paymentReference" maxLength={200} disabled={busy} /></Field>
            <EvidenceUpload id="subscription-renewal-evidence" tenantId={overview.tenantId} hint={evidenceHint(paymentMethod)} value={evidenceFileId} disabled={busy} preview onChange={setEvidenceFileId} />
          </div>}
          <Field id="subscription-renewal-note" label={t("Note")}><Input name="note" maxLength={500} disabled={busy} /></Field>
          <p className="ui-help">{t("If the plan has not expired yet, the new period starts when the current one ends, so no paid days are lost.")}</p>
          <div className="ui-dialog-footer"><Button type="button" variant="secondary" disabled={busy} onClick={closeRenew}>{t("Cancel")}</Button><Button type="submit" disabled={busy}>{busy ? t("Submitting...") : t("Submit renewal request")}</Button></div>
        </form>
      </Dialog>}
      {toast && <Toast message={toast} onDismiss={() => setToast("")} />}
    </div>
  );
}
