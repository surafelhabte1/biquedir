"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, EmptyState, EvidenceUpload, Field, Input, LoadingState, Notice, SectionCard, Select, StatusBadge, Toast } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { useT } from "../../i18n/client";
import { evidenceHint, isTransfer, paymentMethodOptions } from "../../lib/payment-methods";
import { EDIR_BILLING_INTERVALS, billingIntervalShortLabel, billingPeriodUnit, includedSmsLabel, isEdirBillingInterval, type EdirBillingInterval } from "../../lib/billing-interval";

const NO_PLANS_MESSAGE: Record<EdirBillingInterval, string> = {
  MONTHLY: "There are no monthly plans right now.",
  QUARTERLY: "There are no 3-month plans right now.",
  SEMI_ANNUAL: "There are no 6-month plans right now.",
  YEARLY: "There are no yearly plans right now.",
};

/** SMS add-ons on an EDIR plan last for the month, or for the whole longer subscription period. */
function smsAddonPeriod(interval: string) {
  switch (interval) {
    case "YEARLY": return "per SMS this subscription year";
    case "SEMI_ANNUAL": return "per SMS this 6-month period";
    case "QUARTERLY": return "per SMS this 3-month period";
    default: return "per SMS this month";
  }
}

type PlanOption = {
  planId: string; tierName: string | null; name: string; description: string | null;
  billingInterval: string; priceEtb: string; memberLimit: number | null; maxTenureYears: number | null;
  participantLimit: number | null; maxPoolEtb: string | null; cycleFrequency: string | null;
  includedSms: number | null; features: Array<{ key: string; label: string }>;
  eligible: boolean; reason: string | null; isCurrent?: boolean;
};
type PlanRequestRecord = { requestId: string; planId: string; requestType?: string; memberCapacityAdded?: number; participantCapacityAdded?: number; smsCapacityAdded?: number; billingMode: string; amountEtb: string; status: string; submittedAt: string; reviewedAt?: string | null; reviewNote?: string | null; paymentMethod?: string };
type PlanList = {
  currentCount: number; pendingRequest: PlanRequestRecord | null; requestHistory: PlanRequestRecord[]; plans: PlanOption[];
  currentSubscription: null | { subscriptionId: string; planId: string; billingMode: string; billingInterval: string; memberCapacity: number | null; participantCapacity: number | null; smsCapacity: number | null; smsUsed: number; additionalMembers: number; additionalParticipants: number; additionalSms: number };
  roundsGenerated: boolean; finishedCycle: boolean; planChangeAllowed: boolean;
  addonPricing: { memberEtb: string | null; participantEtb: string | null; smsEtb: string | null };
};

function planInterval(plan: PlanOption): EdirBillingInterval {
  return isEdirBillingInterval(plan.billingInterval) ? plan.billingInterval : "MONTHLY";
}
function etb(amount: string | number) {
  return `ETB ${Number(amount).toLocaleString("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function todayInEthiopia() {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Africa/Addis_Ababa", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (key: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === key)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function paymentAmount(plan: PlanOption, product: "EDIR" | "EQUB", billingMode: "PER_CYCLE" | "PER_ROUND", participantCount: number) {
  return product === "EQUB" && billingMode === "PER_ROUND"
    ? etb(Math.round(Number(plan.priceEtb) / Math.max(1, participantCount)))
    : etb(plan.priceEtb);
}

export function AvailableSubscriptionPlans({ tenantId, product, workspaceId, cycleId }: {
  tenantId: string; product: "EDIR" | "EQUB"; workspaceId: string;
  cycleId?: string;
}) {
  const t = useT();
  const router = useRouter();
  const [data, setData] = useState<PlanList | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [selected, setSelected] = useState<PlanOption | null>(null);
  const [billingMode, setBillingMode] = useState<"PER_CYCLE" | "PER_ROUND">("PER_CYCLE");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [evidenceFileId, setEvidenceFileId] = useState<string | undefined>();
  const [loadVersion, setLoadVersion] = useState(0);
  const [capacityDialogOpen, setCapacityDialogOpen] = useState(false);
  const [memberUnits, setMemberUnits] = useState("0");
  const [participantUnits, setParticipantUnits] = useState("0");
  const [smsUnits, setSmsUnits] = useState("0");
  const [intervalTab, setIntervalTab] = useState<EdirBillingInterval | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const query = new URLSearchParams({ product, workspaceId });
      if (cycleId) query.set("cycleId", cycleId);
      const response = await fetch(`/api/platform/tenants/${encodeURIComponent(tenantId)}/subscription/available-plans?${query}`, { credentials: "same-origin", cache: "no-store" });
      const payload = await response.json().catch(() => null) as (PlanList & { message?: string }) | null;
      if (!response.ok) throw new Error(payload?.message || t("Could not load available plans."));
      setData(payload as PlanList);
    } catch (cause) {
      setError(cause instanceof Error ? t(cause.message) : t("Could not load available plans."));
    } finally { setLoading(false); }
  }, [cycleId, product, t, tenantId, workspaceId]);
  useEffect(() => { void load(); }, [load, loadVersion]);

  // EDIR plans are grouped by billing interval. Until the user picks a tab, open
  // the one holding the current plan, else the first interval that has plans.
  const planCounts = useMemo(() => Object.fromEntries(EDIR_BILLING_INTERVALS.map((interval) => [
    interval, data?.plans.filter((plan) => planInterval(plan) === interval).length ?? 0,
  ])) as Record<EdirBillingInterval, number>, [data]);
  const currentInterval = data?.currentSubscription?.billingInterval;
  // Only intervals that have plans get a tab.
  const availableIntervals = EDIR_BILLING_INTERVALS.filter((interval) => planCounts[interval] > 0);
  const activeInterval: EdirBillingInterval = intervalTab && availableIntervals.includes(intervalTab) ? intervalTab
    : isEdirBillingInterval(currentInterval) && availableIntervals.includes(currentInterval) ? currentInterval
      : availableIntervals[0] ?? "MONTHLY";
  const visiblePlans = useMemo(() => !data ? [] : product !== "EDIR" ? data.plans
    : data.plans.filter((plan) => planInterval(plan) === activeInterval), [activeInterval, data, product]);

  const amount = useMemo(() => selected && data ? paymentAmount(selected, product, billingMode, data.currentCount) : "", [billingMode, data, product, selected]);

  const addonAmount = useMemo(() => {
    if (!data?.currentSubscription) return "ETB 0.00";
    const memberCount = Number(memberUnits) || 0;
    const participantCount = Number(participantUnits) || 0;
    const smsCount = Number(smsUnits) || 0;
    const memberCost = memberCount * Number(data.addonPricing.memberEtb ?? 0);
    const participantCost = participantCount * Number(data.addonPricing.participantEtb ?? 0);
    const smsCost = smsCount * Number(data.addonPricing.smsEtb ?? 0);
    return etb(memberCost + participantCost + smsCost);
  }, [data, memberUnits, participantUnits, smsUnits]);

  const capacityOptionsAvailable = !!data?.currentSubscription && (
    (product === "EDIR" && data.currentSubscription.memberCapacity !== null && Number(data.addonPricing.memberEtb) > 0)
    || (product === "EQUB" && data.currentSubscription.participantCapacity !== null && Number(data.addonPricing.participantEtb) > 0)
    || (data.currentSubscription.smsCapacity !== null && Number(data.addonPricing.smsEtb) > 0)
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy) return;
    setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const paymentReference = String(form.get("paymentReference") ?? "").trim();
    const note = String(form.get("note") ?? "").trim();
    try {
      const response = await fetch(`/api/platform/tenants/${encodeURIComponent(tenantId)}/subscription/requests`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productCode: product, workspaceId, ...(cycleId ? { cycleId } : {}), planId: selected.planId,
          billingMode: product === "EQUB" ? billingMode : "PER_CYCLE", paymentMethod,
          paymentDate: String(form.get("paymentDate") ?? ""),
          ...(paymentReference ? { paymentReference } : {}),
          ...(evidenceFileId ? { evidenceFileId } : {}),
          ...(note ? { note } : {}),
        }),
      });
      const payload = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(payload?.message || t("Could not submit the subscription plan request."));
      setSelected(null); setEvidenceFileId(undefined); setPaymentMethod("CASH");
      setToast(t("Payment submitted for platform review."));
      setLoadVersion((version) => version + 1);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? t(cause.message) : t("Could not submit the subscription plan request."));
    } finally { setBusy(false); }
  }

  async function submitCapacityAddon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subscription = data?.currentSubscription;
    if (!subscription || busy) return;
    const memberCapacityAdded = product === "EDIR" ? Math.max(0, Number(memberUnits) || 0) : 0;
    const participantCapacityAdded = product === "EQUB" ? Math.max(0, Number(participantUnits) || 0) : 0;
    const smsCapacityAdded = Math.max(0, Number(smsUnits) || 0);
    if (memberCapacityAdded + participantCapacityAdded + smsCapacityAdded < 1) {
      setError(t("Enter at least one capacity amount to add."));
      return;
    }
    setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const paymentReference = String(form.get("paymentReference") ?? "").trim();
    const note = String(form.get("note") ?? "").trim();
    try {
      const response = await fetch(`/api/platform/tenants/${encodeURIComponent(tenantId)}/subscription/requests`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productCode: product, requestType: "CAPACITY_ADDON", workspaceId, ...(cycleId ? { cycleId } : {}), planId: subscription.planId,
          billingMode: subscription.billingMode, memberCapacityAdded, participantCapacityAdded, smsCapacityAdded,
          paymentMethod,
          paymentDate: String(form.get("paymentDate") ?? ""),
          ...(paymentReference ? { paymentReference } : {}),
          ...(evidenceFileId ? { evidenceFileId } : {}),
          ...(note ? { note } : {}),
        }),
      });
      const payload = await response.json().catch(() => null) as { message?: string } | null;
      if (!response.ok) throw new Error(payload?.message || t("Could not submit the capacity request."));
      setCapacityDialogOpen(false); setEvidenceFileId(undefined); setPaymentMethod("CASH");
      setMemberUnits("0"); setParticipantUnits("0"); setSmsUnits("0");
      setToast(t("Capacity request submitted for platform review."));
      setLoadVersion((version) => version + 1);
      router.refresh();
    } catch (cause) { setError(cause instanceof Error ? t(cause.message) : t("Could not submit the capacity request.")); }
    finally { setBusy(false); }
  }

  return <div className="ui-workflow available-subscription-plans">
    {toast && <Toast message={toast} onDismiss={() => setToast("")} />}
    {error && !selected && <Notice tone="error">{t(error)}</Notice>}
    {data?.pendingRequest && <Notice tone="info">{data.pendingRequest.requestType === "CAPACITY_ADDON" ? t("A capacity add-on payment is awaiting platform review.") : t("A payment for a subscription plan is awaiting platform review. You can apply for another plan after it is reviewed.")}</Notice>}
    {product === "EQUB" && data?.finishedCycle && <Notice tone="info">{t("This cycle is finished. Choose a plan when requesting the next cycle.")}</Notice>}
    {product === "EQUB" && data?.roundsGenerated && !data?.finishedCycle && <Notice tone="info">{t("EQUB plans cannot be changed after the first round is generated. You can still add participant or SMS capacity.")}</Notice>}
    {data?.currentSubscription && !data.finishedCycle && !capacityOptionsAvailable && <Notice tone="info">{t("No priced capacity add-ons are configured for this plan. Contact the platform administrator to set add-on prices.")}</Notice>}
    <SectionCard title={t("Available plans")} actions={data?.currentSubscription && !data.finishedCycle ? <Button type="button" variant="secondary" disabled={!!data.pendingRequest || !capacityOptionsAvailable} onClick={() => { setCapacityDialogOpen(true); setError(""); }}>{t("Increase capacity")}</Button> : undefined}>
      {loading ? <LoadingState label={t("Loading available plans...")} /> : !data?.plans.length ? <EmptyState title={t("No plans available")}>{t("There are no active plans for this product right now.")}</EmptyState> : <>
        {product === "EDIR" && <div className="ui-tabs available-plan-tabs" role="tablist" aria-label={t("Billing period")}>
          {availableIntervals.map((interval) => <button type="button" role="tab" key={interval} id={`available-plan-tab-${interval}`} aria-controls="available-plan-panel" aria-selected={activeInterval === interval} aria-current={activeInterval === interval ? "true" : undefined} onClick={() => setIntervalTab(interval)}>
            {t(billingIntervalShortLabel(interval))} <span className="available-plan-tab-count">{planCounts[interval]}</span>
          </button>)}
        </div>}
        {product === "EQUB" && <p className="ui-muted available-plan-capacity">{t("Active participants: {count}", { count: data.currentCount })}</p>}
        {!visiblePlans.length ? <EmptyState title={t("No plans available")}>{t(NO_PLANS_MESSAGE[activeInterval])}</EmptyState> :
        <div className="available-plan-grid" id="available-plan-panel" role={product === "EDIR" ? "tabpanel" : undefined} aria-labelledby={product === "EDIR" ? `available-plan-tab-${activeInterval}` : undefined}>{visiblePlans.map((plan) => <article key={plan.planId} className={`available-plan-card${!plan.eligible ? " is-unavailable" : ""}${plan.isCurrent ? " is-current" : ""}`}>
          <header><div><h3>{plan.tierName ?? plan.name}</h3></div><strong>{etb(plan.priceEtb)}<small>{product === "EDIR" ? ` / ${t(billingPeriodUnit(plan.billingInterval))}` : ` / ${t("cycle")}`}</small></strong></header>
          {plan.description && <p>{plan.description}</p>}
          <dl>
            {product === "EDIR" ? <>
              <div><dt>{t("Maximum active members")}</dt><dd>{plan.memberLimit == null ? t("Unlimited") : plan.memberLimit.toLocaleString()}</dd></div>
              {plan.maxTenureYears != null && <div><dt>{t("Maximum EDIR age")}</dt><dd>{t("Up to {count} years", { count: plan.maxTenureYears })}</dd></div>}
              <div><dt>{t(includedSmsLabel(plan.billingInterval))}</dt><dd>{plan.includedSms == null ? t("Unlimited") : plan.includedSms.toLocaleString()}</dd></div>
            </> : <>
              <div><dt>{t("Maximum participants")}</dt><dd>{plan.participantLimit == null ? t("Unlimited") : plan.participantLimit.toLocaleString()}</dd></div>
              <div><dt>{t("Maximum cycle pool")}</dt><dd>{plan.maxPoolEtb == null ? t("Unlimited") : etb(plan.maxPoolEtb)}</dd></div>
              <div><dt>{t("Cycle frequency")}</dt><dd>{t(plan.cycleFrequency === "DAILY_WEEKLY" ? "Daily / weekly" : plan.cycleFrequency === "MONTHLY_BIWEEKLY" ? "Monthly / bi-weekly" : "Custom")}</dd></div>
              <div><dt>{t("Included SMS / cycle")}</dt><dd>{plan.includedSms == null ? t("Unlimited") : plan.includedSms.toLocaleString()}</dd></div>
            </>}
          </dl>
          {!!plan.features.length && <div className="available-plan-features"><strong>{t("Included features")}</strong><ul>{plan.features.map((feature) => <li key={feature.key}>{feature.label}</li>)}</ul></div>}
          {!plan.eligible && plan.reason && <p className="available-plan-ineligible" role="status">{t(plan.reason)}</p>}
          <Button type="button" disabled={!plan.eligible || !!data.pendingRequest || !data.planChangeAllowed} onClick={() => { setSelected(plan); setBillingMode("PER_CYCLE"); setPaymentMethod("CASH"); setEvidenceFileId(undefined); setError(""); }}>{plan.isCurrent ? t("Current plan") : t("Apply for this plan")}</Button>
        </article>)}</div>}
      </>}
    </SectionCard>
    {!!data?.requestHistory.length && <SectionCard title={t("Previous plan requests")}>
      <div className="available-plan-history">{data.requestHistory.map((request) => <article key={request.requestId}><div><StatusBadge status={request.status} /><strong>{etb(request.amountEtb)}</strong></div><p>{t("Submitted {date}", { date: new Date(request.submittedAt).toLocaleString(t.locale === "am" ? "am-ET" : "en-ET") })}{request.reviewNote ? ` · ${request.reviewNote}` : ""}</p></article>)}</div>
    </SectionCard>}
    {selected && <Dialog title={t("Apply for {plan}", { plan: selected.tierName ?? selected.name })} description={t("Submit payment details for platform review. The plan is assigned after approval.")} busy={busy} onClose={() => { if (!busy) { setSelected(null); setError(""); } }}>
      <form className="ui-form" onSubmit={submit}>
        {error && <Notice tone="error">{t(error)}</Notice>}
        {product === "EQUB" && <Field id="subscription-plan-billing-mode" label={t("Payment option")} required><Select value={billingMode} onChange={(event) => setBillingMode(event.target.value as "PER_CYCLE" | "PER_ROUND")} disabled={busy}><option value="PER_CYCLE">{t("One payment per cycle")}</option><option value="PER_ROUND">{t("Equal payments per round")}</option></Select></Field>}
        <div className="available-plan-payment-amount"><span>{billingMode === "PER_ROUND" ? t("First payment due now") : t("Payment amount")}</span><strong>{amount}</strong></div>
        <div className="ui-form-grid">
          <Field id="subscription-plan-payment-method" label={t("Payment method")} required><Select value={paymentMethod} onChange={(event) => { setPaymentMethod(event.target.value); setEvidenceFileId(undefined); }} disabled={busy}>{paymentMethodOptions.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}</Select></Field>
          <Field id="subscription-plan-payment-date" label={t("Payment date")} required><Input name="paymentDate" type="date" defaultValue={todayInEthiopia()} required disabled={busy} /></Field>
        </div>
        {isTransfer(paymentMethod) && <div className="ui-form-grid">
          <Field id="subscription-plan-payment-reference" label={t("Transaction ID")}><Input name="paymentReference" maxLength={200} disabled={busy} /></Field>
          <EvidenceUpload id="subscription-plan-evidence" tenantId={tenantId} hint={evidenceHint(paymentMethod)} value={evidenceFileId} disabled={busy} preview onChange={setEvidenceFileId} />
        </div>}
        <Field id="subscription-plan-payment-note" label={t("Note")}><Input name="note" maxLength={500} disabled={busy} /></Field>
        <p className="ui-help">{t("The platform administrator will review the payment and assign this plan if approved.")}</p>
        <div className="ui-dialog-footer"><Button type="button" variant="secondary" disabled={busy} onClick={() => setSelected(null)}>{t("Cancel")}</Button><Button type="submit" disabled={busy}>{busy ? t("Submitting...") : t("Submit payment")}</Button></div>
      </form>
    </Dialog>}
    {capacityDialogOpen && data?.currentSubscription && <Dialog title={t("Add capacity")} description={t("Choose extra capacity for the current subscription. It is added after the platform administrator approves your payment.")} busy={busy} onClose={() => { if (!busy) { setCapacityDialogOpen(false); setError(""); } }}>
      <form className="ui-form" onSubmit={submitCapacityAddon}>
        {error && <Notice tone="error">{t(error)}</Notice>}
        <div className="ui-form-grid">
          {product === "EDIR" && data.currentSubscription.memberCapacity !== null && Number(data.addonPricing.memberEtb) > 0 && <Field id="addon-members" label={t("Additional members")} hint={`${etb(data.addonPricing.memberEtb!)} ${t("per member for this billing period")}`}><Input type="number" min="0" max="100000" step="1" inputMode="numeric" value={memberUnits} onChange={(event) => setMemberUnits(event.target.value)} disabled={busy} /></Field>}
          {product === "EQUB" && data.currentSubscription.participantCapacity !== null && Number(data.addonPricing.participantEtb) > 0 && <Field id="addon-participants" label={t("Additional participants")} hint={`${etb(data.addonPricing.participantEtb!)} ${t("per participant for this cycle")}`}><Input type="number" min="0" max="100000" step="1" inputMode="numeric" value={participantUnits} onChange={(event) => setParticipantUnits(event.target.value)} disabled={busy} /></Field>}
          {data.currentSubscription.smsCapacity !== null && Number(data.addonPricing.smsEtb) > 0 && <Field id="addon-sms" label={t("Additional SMS")} hint={`${etb(data.addonPricing.smsEtb!)} ${t(product === "EDIR" ? smsAddonPeriod(data.currentSubscription.billingInterval) : "per SMS this cycle")}`}><Input type="number" min="0" max="1000000" step="1" inputMode="numeric" value={smsUnits} onChange={(event) => setSmsUnits(event.target.value)} disabled={busy} /></Field>}
        </div>
        <div className="available-plan-payment-amount"><span>{t("Payment amount")}</span><strong>{addonAmount}</strong></div>
        <div className="ui-form-grid">
          <Field id="capacity-addon-payment-method" label={t("Payment method")} required><Select value={paymentMethod} onChange={(event) => { setPaymentMethod(event.target.value); setEvidenceFileId(undefined); }} disabled={busy}>{paymentMethodOptions.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}</Select></Field>
          <Field id="capacity-addon-payment-date" label={t("Payment date")} required><Input name="paymentDate" type="date" defaultValue={todayInEthiopia()} required disabled={busy} /></Field>
        </div>
        {isTransfer(paymentMethod) && <div className="ui-form-grid">
          <Field id="capacity-addon-payment-reference" label={t("Transaction ID")}><Input name="paymentReference" maxLength={200} disabled={busy} /></Field>
          <EvidenceUpload id="capacity-addon-evidence" tenantId={tenantId} hint={evidenceHint(paymentMethod)} value={evidenceFileId} disabled={busy} preview onChange={setEvidenceFileId} />
        </div>}
        <Field id="capacity-addon-note" label={t("Note")}><Input name="note" maxLength={500} disabled={busy} /></Field>
        <p className="ui-help">{t(product === "EDIR" ? "Added member capacity lasts for this plan period. Added SMS lasts for the current EDIR subscription period." : "Added participant capacity and SMS last for the current EQUB cycle.")}</p>
        <div className="ui-dialog-footer"><Button type="button" variant="secondary" disabled={busy} onClick={() => setCapacityDialogOpen(false)}>{t("Cancel")}</Button><Button type="submit" disabled={busy}>{busy ? t("Submitting...") : t("Submit capacity payment")}</Button></div>
      </form>
    </Dialog>}
  </div>;
}
