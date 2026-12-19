"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Button, DataTable, DirectoryToolbar, EmptyState, Field, Input, LoadingState, Notice, Pagination, SectionCard, Select, StatusBadge, Toast } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { useT } from "../../i18n/client";
import { formatEthiopian } from "../../i18n/ethiopian";
import { EDIR_BILLING_INTERVALS, billingIntervalLabel, billingIntervalRank, billingPeriodUnit, includedSmsLabel, priceFieldLabel, type PlanBillingInterval } from "../../lib/billing-interval";

type Product = "EDIR" | "EQUB";
type Interval = PlanBillingInterval;
type Frequency = "MONTHLY_BIWEEKLY" | "DAILY_WEEKLY" | "CUSTOM";
type EdirFeatures = {
  duesAndFines: boolean; fullTreasury: boolean; multiAccountTreasury: boolean; penaltyAndRegularFeeTracking: boolean;
  deathPayoutTracking: boolean; assetMaintenanceTracking: boolean; interEdirLiabilityInvoices: boolean; budgetForecasting: boolean;
  monthlyCollectionReports: boolean; assemblyReports: boolean; customCommitteeReports: boolean;
  basicAuditHistory: boolean; immutableFinancialHistory: boolean; forensicAuditHistory: boolean;
  selfServiceImport: boolean; assistedImport: boolean;
  basicSms: boolean; duesAndMourningAlerts: boolean; urgentFuneralBroadcasts: boolean; customSenderId: boolean;
  auditRetentionDays: number | null;
};
type Plan = {
  planId: string; productCode: Product; tierName: string | null; name: string; description: string | null;
  billingInterval: Interval; priceEtb: string; memberLimit: number | null;
  maxPoolEtb: string | null; participantLimit: number | null; cycleFrequency: Frequency | null;
  maxTenureYears: number | null; includedSms: number | null;
  features: EdirFeatures | null;
  status: "ACTIVE" | "ARCHIVED"; createdAt: string; updatedAt: string;
  createdByUserId: string | null;
};
type PlanSubscriber = {
  subscriptionId: string;
  productCode: Product;
  organizationName: string;
  cycleName: string | null;
  billingInterval: Interval;
  priceEtb: string;
  startedAt: string;
};
type Draft = {
  tierName: string; description: string; billingInterval: Interval; priceEtb: string;
  capacity: string; maxPoolEtb: string; cycleFrequency: Frequency;
  maxTenureYears: string; includedSms: string;
  features: EdirFeatures;
};
const defaultTier = (product: Product) => product === "EDIR" ? "Basic" : "Basic";
function defaultEdirFeatures(tier: string): EdirFeatures {
  const standard = tier === "Standard" || tier === "Premium", premium = tier === "Premium";
  return { duesAndFines: true, fullTreasury: standard, multiAccountTreasury: premium, penaltyAndRegularFeeTracking: true, deathPayoutTracking: true,
    assetMaintenanceTracking: standard, interEdirLiabilityInvoices: premium, budgetForecasting: premium,
    monthlyCollectionReports: true, assemblyReports: standard, customCommitteeReports: premium,
    basicAuditHistory: true, immutableFinancialHistory: standard, forensicAuditHistory: premium,
    selfServiceImport: !standard, assistedImport: standard, basicSms: true, duesAndMourningAlerts: standard,
    urgentFuneralBroadcasts: premium, customSenderId: premium, auditRetentionDays: premium ? null : standard ? 365 : 30 };
}
const blankDraft = (product: Product): Draft => ({ tierName: defaultTier(product), description: "", billingInterval: product === "EDIR" ? "MONTHLY" : "PER_CYCLE", priceEtb: "", capacity: "", maxPoolEtb: "", cycleFrequency: "MONTHLY_BIWEEKLY", maxTenureYears: "", includedSms: "", features: defaultEdirFeatures(defaultTier(product)) });
type AddonPricing = { edirAdditionalMemberMonthlyEtb: string | null; edirAdditionalMemberYearlyEtb: string | null; edirAdditionalSmsPriceEtb: string | null; equbAdditionalParticipantEtb: string | null; equbAdditionalSmsPriceEtb: string | null };
const emptyAddonPricing: AddonPricing = { edirAdditionalMemberMonthlyEtb: null, edirAdditionalMemberYearlyEtb: null, edirAdditionalSmsPriceEtb: null, equbAdditionalParticipantEtb: null, equbAdditionalSmsPriceEtb: null };

async function readApiError(response: Response) {
  const payload = await response.json().catch(() => null) as { message?: unknown } | null;
  return typeof payload?.message === "string" ? payload.message : "The request could not be completed. Please try again.";
}
const nullableNumber = (value: string) => value.trim() === "" ? null : Number(value);
const nullableAmount = (value: string) => value.trim() === "" ? null : value.trim();
function billingLabel(interval: Interval) { return billingIntervalLabel(interval); }
/** Stored plan names stay in English, e.g. "EDIR Basic 3 Months". */
const PLAN_NAME_SUFFIX: Partial<Record<Interval, string>> = { MONTHLY: "Monthly", QUARTERLY: "3 Months", SEMI_ANNUAL: "6 Months", YEARLY: "Yearly" };
function frequencyLabel(frequency: Frequency | null) { return frequency === "DAILY_WEEKLY" ? "Daily / weekly" : frequency === "CUSTOM" ? "Custom" : frequency === "MONTHLY_BIWEEKLY" ? "Monthly / bi-weekly" : "-"; }
function money(value: string | null, t: ReturnType<typeof useT>) { return value == null ? t("Unlimited") : `ETB ${Number(value).toLocaleString(t.locale === "am" ? "am-ET" : "en-ET", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`; }
function poolRange(plan: Plan, t: ReturnType<typeof useT>) {
  return plan.maxPoolEtb == null ? t("No maximum") : `${t("Up to")} ${money(plan.maxPoolEtb, t)}`;
}
function memberRange(plan: Plan, t: ReturnType<typeof useT>) {
  return plan.memberLimit == null ? t("Unlimited") : t("Up to {count}", { count: plan.memberLimit.toLocaleString(t.locale === "am" ? "am-ET" : "en-ET") });
}
function subscriptionDate(value: string, locale: string) {
  return formatEthiopian(value, locale === "am" ? "am" : "en");
}
function tenureRange(plan: Plan, t: ReturnType<typeof useT>) {
  return plan.maxTenureYears == null ? t("No maximum") : t("Up to {count} years", { count: plan.maxTenureYears });
}
function normalizeFeatures(value: unknown, tier = "Basic"): EdirFeatures {
  const raw = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const defaults = defaultEdirFeatures(tier);
  const legacy = "financeLevel" in raw || "reportLevel" in raw || "auditLevel" in raw;
  return {
    duesAndFines: typeof raw.duesAndFines === "boolean" ? raw.duesAndFines : legacy || defaults.duesAndFines,
    fullTreasury: typeof raw.fullTreasury === "boolean" ? raw.fullTreasury : raw.financeLevel === "FULL_TREASURY" || raw.financeLevel === "MULTI_ACCOUNT" || defaults.fullTreasury,
    multiAccountTreasury: typeof raw.multiAccountTreasury === "boolean" ? raw.multiAccountTreasury : raw.financeLevel === "MULTI_ACCOUNT" || defaults.multiAccountTreasury,
    penaltyAndRegularFeeTracking: typeof raw.penaltyAndRegularFeeTracking === "boolean" ? raw.penaltyAndRegularFeeTracking : Boolean(raw.penaltyFeeTracking || raw.regularFeeTracking) || defaults.penaltyAndRegularFeeTracking,
    deathPayoutTracking: typeof raw.deathPayoutTracking === "boolean" ? raw.deathPayoutTracking : legacy || defaults.deathPayoutTracking,
    assetMaintenanceTracking: typeof raw.assetMaintenanceTracking === "boolean" ? raw.assetMaintenanceTracking : defaults.assetMaintenanceTracking,
    interEdirLiabilityInvoices: typeof raw.interEdirLiabilityInvoices === "boolean" ? raw.interEdirLiabilityInvoices : defaults.interEdirLiabilityInvoices,
    budgetForecasting: typeof raw.budgetForecasting === "boolean" ? raw.budgetForecasting : defaults.budgetForecasting,
    monthlyCollectionReports: typeof raw.monthlyCollectionReports === "boolean" ? raw.monthlyCollectionReports : legacy || defaults.monthlyCollectionReports,
    assemblyReports: typeof raw.assemblyReports === "boolean" ? raw.assemblyReports : raw.reportLevel === "GENERAL_ASSEMBLY" || raw.reportLevel === "CUSTOM_COMMITTEE" || defaults.assemblyReports,
    customCommitteeReports: typeof raw.customCommitteeReports === "boolean" ? raw.customCommitteeReports : raw.reportLevel === "CUSTOM_COMMITTEE" || defaults.customCommitteeReports,
    basicAuditHistory: typeof raw.basicAuditHistory === "boolean" ? raw.basicAuditHistory : legacy || defaults.basicAuditHistory,
    immutableFinancialHistory: typeof raw.immutableFinancialHistory === "boolean" ? raw.immutableFinancialHistory : raw.auditLevel === "IMMUTABLE_FINANCIAL" || raw.auditLevel === "FORENSIC" || defaults.immutableFinancialHistory,
    forensicAuditHistory: typeof raw.forensicAuditHistory === "boolean" ? raw.forensicAuditHistory : raw.auditLevel === "FORENSIC" || defaults.forensicAuditHistory,
    selfServiceImport: typeof raw.selfServiceImport === "boolean" ? raw.selfServiceImport : raw.memberImport === "SELF_SERVICE" || (!raw.memberImport && defaults.selfServiceImport),
    assistedImport: typeof raw.assistedImport === "boolean" ? raw.assistedImport : raw.memberImport === "ASSISTED" || (!raw.memberImport && defaults.assistedImport),
    basicSms: typeof raw.basicSms === "boolean" ? raw.basicSms : legacy || defaults.basicSms,
    duesAndMourningAlerts: typeof raw.duesAndMourningAlerts === "boolean" ? raw.duesAndMourningAlerts : raw.smsCapability === "DUES_AND_MOURNING_ALERTS" || raw.smsCapability === "URGENT_FUNERAL_BROADCASTS" || defaults.duesAndMourningAlerts,
    urgentFuneralBroadcasts: typeof raw.urgentFuneralBroadcasts === "boolean" ? raw.urgentFuneralBroadcasts : raw.smsCapability === "URGENT_FUNERAL_BROADCASTS" || defaults.urgentFuneralBroadcasts,
    customSenderId: typeof raw.customSenderId === "boolean" ? raw.customSenderId : defaults.customSenderId,
    auditRetentionDays: typeof raw.auditRetentionDays === "number" || raw.auditRetentionDays === null ? raw.auditRetentionDays : defaults.auditRetentionDays,
  };
}
function featureSummary(features: EdirFeatures | null, tier: string | null, options: { key: keyof Omit<EdirFeatures, "auditRetentionDays">; label: string }[]) {
  if (!features) return [];
  const value = normalizeFeatures(features, tier ?? "Basic");
  return options.filter(({ key }) => value[key]).map(({ label }) => label);
}

export function SubscriptionPlanCatalog() {
  const t = useT();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [addonDraft, setAddonDraft] = useState<Record<keyof AddonPricing, string>>({ edirAdditionalMemberMonthlyEtb: "", edirAdditionalMemberYearlyEtb: "", edirAdditionalSmsPriceEtb: "", equbAdditionalParticipantEtb: "", equbAdditionalSmsPriceEtb: "" });
  const [pricingBusy, setPricingBusy] = useState(false);
  const [featureOptions, setFeatureOptions] = useState<{ key: keyof Omit<EdirFeatures, "auditRetentionDays">; label: string }[]>([]);
  const [product, setProduct] = useState<Product>("EDIR");
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [addonPricingOpen, setAddonPricingOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorStep, setEditorStep] = useState<1 | 2>(1);
  const planFormRef = useRef<HTMLFormElement>(null);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [subscribers, setSubscribers] = useState<PlanSubscriber[]>([]);
  const [subscribersLoading, setSubscribersLoading] = useState(false);
  const [subscribersError, setSubscribersError] = useState("");
  const [subscriberPage, setSubscriberPage] = useState(1);
  const [subscriberPageSize, setSubscriberPageSize] = useState(10);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [statusTarget, setStatusTarget] = useState<Plan | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Plan | null>(null);
  const [draft, setDraft] = useState<Draft>(blankDraft("EDIR"));

  async function load() {
    setLoading(true); setError("");
    try {
      const [plansResponse, featuresResponse, pricingResponse] = await Promise.all([
        fetch("/api/platform/subscription-plans", { credentials: "same-origin", cache: "no-store" }),
        fetch("/api/platform/subscription-plans/feature-catalog", { credentials: "same-origin", cache: "no-store" }),
        fetch("/api/platform/subscription-plans/addon-pricing", { credentials: "same-origin", cache: "no-store" }),
      ]);
      if (!plansResponse.ok) throw new Error(await readApiError(plansResponse));
      if (!featuresResponse.ok) throw new Error(await readApiError(featuresResponse));
      if (!pricingResponse.ok) throw new Error(await readApiError(pricingResponse));
      const [value, features, pricing] = await Promise.all([plansResponse.json(), featuresResponse.json(), pricingResponse.json()]) as [Plan[], { key: keyof Omit<EdirFeatures, "auditRetentionDays">; label: string }[], AddonPricing];
      setPlans(Array.isArray(value) ? value : []);
      setFeatureOptions(Array.isArray(features) ? features : []);
      setAddonDraft(Object.fromEntries(Object.entries(pricing ?? emptyAddonPricing).map(([key, amount]) => [key, amount ?? ""])) as Record<keyof AddonPricing, string>);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load the plan catalog."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  useEffect(() => {
    const planId = selectedPlan?.planId;
    if (!planId) {
      setSubscribers([]);
      setSubscribersError("");
      setSubscribersLoading(false);
      setSubscriberPage(1);
      return;
    }
    let cancelled = false;
    setSubscribersLoading(true);
    setSubscribersError("");
    setSubscribers([]);
    setSubscriberPage(1);
    void fetch(`/api/platform/subscription-plans/${encodeURIComponent(planId)}/subscribers`, { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await readApiError(response));
        return response.json() as Promise<PlanSubscriber[]>;
      })
      .then((rows) => { if (!cancelled) setSubscribers(Array.isArray(rows) ? rows : []); })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setSubscribers([]);
          setSubscribersError(cause instanceof Error ? cause.message : "Unable to load subscribed organizations.");
        }
      })
      .finally(() => { if (!cancelled) setSubscribersLoading(false); });
    return () => { cancelled = true; };
  }, [selectedPlan?.planId]);

  const subscriberPageCount = Math.max(1, Math.ceil(subscribers.length / subscriberPageSize));
  const visibleSubscribers = subscribers.slice((subscriberPage - 1) * subscriberPageSize, subscriberPage * subscriberPageSize);

  const visible = useMemo(() => plans.filter((plan) => plan.productCode === product
    && (statusFilter === "ALL" || plan.status === statusFilter)
    && (!search.trim() || `${plan.name} ${plan.tierName ?? ""} ${plan.description ?? ""}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())))
    .sort((a, b) => {
      const tierOrder = product === "EDIR"
        ? ["Basic", "Standard", "Premium"]
        : ["Basic", "Basic / Standard", "Standard", "Premium", "Premium Enterprise"];
      const rankA = tierOrder.indexOf(a.tierName ?? "");
      const rankB = tierOrder.indexOf(b.tierName ?? "");
      const byTier = (rankA < 0 ? tierOrder.length : rankA) - (rankB < 0 ? tierOrder.length : rankB);
      if (byTier) return byTier;
      if (product === "EDIR") return billingIntervalRank(a.billingInterval) - billingIntervalRank(b.billingInterval);
      const byPool = Number(a.maxPoolEtb ?? Number.POSITIVE_INFINITY) - Number(b.maxPoolEtb ?? Number.POSITIVE_INFINITY);
      if (byPool) return byPool;
      return (a.cycleFrequency === "MONTHLY_BIWEEKLY" ? 0 : a.cycleFrequency === "DAILY_WEEKLY" ? 1 : 2)
        - (b.cycleFrequency === "MONTHLY_BIWEEKLY" ? 0 : b.cycleFrequency === "DAILY_WEEKLY" ? 1 : 2);
    }), [plans, product, statusFilter, search]);
  const clientPlans = visible.filter((plan) => plan.status === "ACTIVE");

  function openCreate() { setEditing(null); setDraft(blankDraft(product)); setEditorStep(1); setError(""); setEditorOpen(true); }
  function openEdit(plan: Plan) {
    setEditing(plan); setProduct(plan.productCode);
    setDraft({ tierName: plan.tierName ?? defaultTier(plan.productCode), description: plan.description ?? "", billingInterval: plan.billingInterval, priceEtb: plan.priceEtb,
      capacity: String(plan.productCode === "EDIR" ? plan.memberLimit ?? "" : plan.participantLimit ?? ""),
      maxPoolEtb: plan.maxPoolEtb ?? "", cycleFrequency: plan.cycleFrequency ?? "MONTHLY_BIWEEKLY",
      maxTenureYears: String(plan.maxTenureYears ?? ""), includedSms: String(plan.includedSms ?? ""), features: normalizeFeatures(plan.features, plan.tierName ?? "Basic") });
    setEditorStep(1); setError(""); setEditorOpen(true);
  }
  function continueToFeatures() {
    if (planFormRef.current?.reportValidity()) setEditorStep(2);
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setError("");
    const productCode = editing?.productCode ?? product;
    const edir = productCode === "EDIR";
    const tierName = draft.tierName.trim();
    const planName = edir
      ? `EDIR ${tierName} ${PLAN_NAME_SUFFIX[draft.billingInterval] ?? "Monthly"}`
      : `EQUB ${tierName} ${draft.maxPoolEtb ? `up to ${draft.maxPoolEtb}` : "unlimited"} ${frequencyLabel(draft.cycleFrequency)}`;
    const payload = {
      productCode, tierName: tierName || null, name: planName, description: draft.description.trim() || undefined,
      billingInterval: edir ? draft.billingInterval : "PER_CYCLE", priceEtb: draft.priceEtb,
      memberLimit: edir ? nullableNumber(draft.capacity) : null,
      maxPoolEtb: edir ? null : nullableAmount(draft.maxPoolEtb),
      participantLimit: edir ? null : nullableNumber(draft.capacity), cycleFrequency: edir ? null : draft.cycleFrequency,
      maxTenureYears: edir ? nullableNumber(draft.maxTenureYears) : null,
      includedSms: nullableNumber(draft.includedSms),
      features: edir ? {
        ...draft.features,
        duesAndFines: false, multiAccountTreasury: false, interEdirLiabilityInvoices: false, assetMaintenanceTracking: false,
        assistedImport: false, basicSms: false, duesAndMourningAlerts: false, customSenderId: false,
        auditRetentionDays: null,
      } : null,
    };
    try {
      const response = await fetch(editing ? `/api/platform/subscription-plans/${encodeURIComponent(editing.planId)}` : "/api/platform/subscription-plans", {
        method: editing ? "PATCH" : "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      setEditorOpen(false); setToast(`${payload.name} ${editing ? "updated" : "created"}.`); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save the subscription plan."); }
    finally { setBusy(false); }
  }
  async function saveAddonPricing() {
    if (pricingBusy) return;
    setPricingBusy(true); setError("");
    try {
      const payload = Object.fromEntries(Object.entries(addonDraft).map(([key, value]) => [key, nullableAmount(value)]));
      const response = await fetch("/api/platform/subscription-plans/addon-pricing", { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) throw new Error(await readApiError(response));
      const value = await response.json() as AddonPricing;
      setAddonDraft(Object.fromEntries(Object.entries(value).map(([key, amount]) => [key, amount ?? ""])) as Record<keyof AddonPricing, string>);
      setAddonPricingOpen(false);
      setToast(t("Global add-on prices saved."));
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("Could not save global add-on prices.")); }
    finally { setPricingBusy(false); }
  }
  async function changeStatus() {
    if (!statusTarget || busy) return; const target = statusTarget, status = target.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE";
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/platform/subscription-plans/${encodeURIComponent(target.planId)}/status`, { method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) });
      if (!response.ok) throw new Error(await readApiError(response));
      setStatusTarget(null); setToast(`${target.name} ${status === "ARCHIVED" ? "archived" : "activated"}.`); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update the plan status."); setStatusTarget(null); }
    finally { setBusy(false); }
  }
  async function deletePlan() {
    if (!deleteTarget || busy) return;
    const target = deleteTarget;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/platform/subscription-plans/${encodeURIComponent(target.planId)}`, { method: "DELETE", credentials: "same-origin" });
      if (!response.ok) throw new Error(await readApiError(response));
      setDeleteTarget(null); setToast(`${target.tierName ?? "Plan"} deleted.`); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete the plan."); setDeleteTarget(null); }
    finally { setBusy(false); }
  }

  return <div className="ui-workflow platform-plan-catalog">
    {error && !editorOpen && !statusTarget && !addonPricingOpen && <Notice tone="error">{t(error)}</Notice>}
    {toast && <Toast message={toast} onDismiss={() => setToast("")} />}
    <div className="platform-plan-tab-row">
      <div className="platform-plan-tabs" role="tablist" aria-label={t("Plan product")}>
        {(["EDIR", "EQUB"] as const).map((item) => <button type="button" role="tab" aria-selected={product === item} className={product === item ? "is-active" : ""} key={item} onClick={() => { setProduct(item); setStatusFilter("ACTIVE"); }}>{item === "EDIR" ? t("EDIR plans") : t("EQUB per cycle")}</button>)}
      </div>
      <div className="platform-plan-tab-actions">
        <Button type="button" variant="secondary" onClick={() => { setError(""); setAddonPricingOpen(true); }}>{t("Add-on pricing")}</Button>
        <Button className="platform-plan-create-button" onClick={openCreate} disabled={busy}>{t("Create plan")}</Button>
      </div>
    </div>
    {addonPricingOpen && <Dialog title={t("Global add-on pricing")} description={t("These rates apply across plans for each product. Set them once here.")} busy={pricingBusy} onClose={() => { if (!pricingBusy) { setAddonPricingOpen(false); setError(""); } }}>
      <div className="platform-plan-form-grid">
        <Field id="global-edir-member-monthly" label={t("EDIR additional member (ETB per month)")} hint={t("3-month and 6-month plans charge this rate times 3 or 6.")}><Input type="number" min="0" step="0.01" inputMode="decimal" value={addonDraft.edirAdditionalMemberMonthlyEtb} onChange={(event) => setAddonDraft((v) => ({ ...v, edirAdditionalMemberMonthlyEtb: event.target.value }))} /></Field>
        <Field id="global-edir-member-yearly" label={t("EDIR additional member (ETB per year)")}><Input type="number" min="0" step="0.01" inputMode="decimal" value={addonDraft.edirAdditionalMemberYearlyEtb} onChange={(event) => setAddonDraft((v) => ({ ...v, edirAdditionalMemberYearlyEtb: event.target.value }))} /></Field>
        <Field id="global-edir-sms-price" label={t("EDIR additional SMS (ETB each)")}><Input type="number" min="0" step="0.0001" inputMode="decimal" value={addonDraft.edirAdditionalSmsPriceEtb} onChange={(event) => setAddonDraft((v) => ({ ...v, edirAdditionalSmsPriceEtb: event.target.value }))} /></Field>
        <Field id="global-equb-participant-price" label={t("EQUB additional participant (ETB per cycle)")}><Input type="number" min="0" step="0.01" inputMode="decimal" value={addonDraft.equbAdditionalParticipantEtb} onChange={(event) => setAddonDraft((v) => ({ ...v, equbAdditionalParticipantEtb: event.target.value }))} /></Field>
        <Field id="global-equb-sms-price" label={t("EQUB additional SMS (ETB each)")}><Input type="number" min="0" step="0.0001" inputMode="decimal" value={addonDraft.equbAdditionalSmsPriceEtb} onChange={(event) => setAddonDraft((v) => ({ ...v, equbAdditionalSmsPriceEtb: event.target.value }))} /></Field>
      </div>
      {error && <Notice tone="error">{t(error)}</Notice>}
      <div className="ui-dialog-footer"><Button type="button" variant="secondary" disabled={pricingBusy} onClick={() => { setAddonPricingOpen(false); setError(""); }}>{t("Cancel")}</Button><Button type="button" disabled={pricingBusy} onClick={() => void saveAddonPricing()}>{pricingBusy ? t("Saving...") : t("Save global prices")}</Button></div>
    </Dialog>}
    <SectionCard title={product === "EDIR" ? t("EDIR plan tiers") : t("EQUB cycle pricing matrix")}>
      <div className="platform-plan-toolbar"><DirectoryToolbar search={search} onSearchChange={setSearch} searchPlaceholder={t("Search plans")} filters={[{ id: "plan-status", label: t("Status"), value: statusFilter, onChange: setStatusFilter, allLabel: t("All statuses"), options: [{ value: "ACTIVE", label: t("Active") }, { value: "ARCHIVED", label: t("Archived") }] }]} onClearFilters={() => setStatusFilter("ALL")} idPrefix="platform-plans" /></div>
      {loading ? <LoadingState label={t("Loading subscription plans...")} /> : visible.length ? <div className="ui-table-scroll"><table className={`ui-table platform-plan-table platform-plan-table--${product.toLocaleLowerCase()}`}>
      <thead><tr>{product === "EDIR" ? <><th>{t("Plan tier")}</th><th>{t("Billing")}</th><th>{t("Price")}</th><th>{t("Maximum active memberships")}</th><th>{t("Maximum EDIR age")}</th><th>{t("SMS per billing period")}</th></> : <><th>{t("Recommended tier")}</th><th>{t("Maximum pool amount")}</th><th>{t("Cycle frequency")}</th><th>{t("Price per cycle")}</th><th>{t("Maximum participants")}</th><th>{t("SMS per cycle")}</th></>}<th>{t("Status")}</th></tr></thead>
        <tbody>{visible.map((plan) => {
          const participantCountLabel = plan.participantLimit == null ? t("Unlimited") : String(plan.participantLimit);
          return <tr key={plan.planId} className={selectedPlan?.planId === plan.planId ? "is-selected" : ""} role="button" tabIndex={0} aria-label={t("View {name} details", { name: `${plan.tierName ?? plan.name} plan` })} aria-expanded={selectedPlan?.planId === plan.planId} onClick={() => setSelectedPlan(plan)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedPlan(plan); } }}>
          {product === "EDIR" ? (
            <>
              <td><strong>{plan.tierName ?? "-"}</strong>{plan.description && <small className="platform-plan-description">{plan.description}</small>}</td>
              <td>{t(billingLabel(plan.billingInterval))}</td>
              <td><strong>{money(plan.priceEtb, t)}</strong></td>
              <td>{memberRange(plan, t)}</td>
              <td>{tenureRange(plan, t)}</td>
              <td>{plan.includedSms == null ? t("Unlimited") : `${plan.includedSms.toLocaleString(t.locale === "am" ? "am-ET" : "en-ET")} ${t("included")}`}</td>
            </>
          ) : (
            <>
              <td><strong>{plan.tierName ?? "-"}</strong>{plan.description && <small className="platform-plan-description">{plan.description}</small>}</td>
              <td>{poolRange(plan, t)}</td>
              <td>{t(frequencyLabel(plan.cycleFrequency))}</td>
              <td><strong>{money(plan.priceEtb, t)}</strong></td>
              <td>{participantCountLabel}</td>
              <td>{plan.includedSms == null ? t("Unlimited") : `${plan.includedSms.toLocaleString(t.locale === "am" ? "am-ET" : "en-ET")} ${t("per cycle")}`}</td>
            </>
          )}
          <td><StatusBadge status={plan.status} label={plan.status === "ACTIVE" ? t("Active") : t("Archived")} /></td>
        </tr>;
        })}</tbody>
      </table></div> : <EmptyState title={search || statusFilter !== "ALL" ? t("No matching plans") : t("No {product} plan templates", { product })}>{search || statusFilter !== "ALL" ? t("Try changing the search or status filter.") : t("The pricing templates from the specification will appear here after the subscription plan migration is applied.")}</EmptyState>}
    </SectionCard>
    <SectionCard title={t("Client view preview")} description={t("Active plans displayed as organization-facing pricing cards.")}>
      {clientPlans.length ? <div className="platform-plan-client-grid">{clientPlans.map((plan) => <article className="platform-plan-client-card" data-tier={(plan.tierName ?? "").toLocaleLowerCase().replaceAll(" ", "-")} key={plan.planId}>
        <div className="platform-plan-client-card-heading"><div className="platform-plan-client-kicker"><span>{t("{product} plan", { product: plan.productCode })}</span><span className="platform-plan-client-tier">{plan.tierName ?? t("Plan")}</span></div><h3>{plan.tierName ?? plan.name}</h3></div>
        <div className="platform-plan-client-price"><strong>{money(plan.priceEtb, t)}</strong><span>{plan.productCode === "EDIR" ? t("per {interval}", { interval: t(billingPeriodUnit(plan.billingInterval)) }) : t("per cycle")}</span></div>
        {plan.description && <p className="platform-plan-client-description">{plan.description}</p>}
        {plan.productCode === "EDIR" ? <>
          <dl className="platform-plan-client-limits"><div><dt>{t("Maximum active memberships")}</dt><dd>{memberRange(plan, t)}</dd></div><div><dt>{t("Maximum EDIR age")}</dt><dd>{tenureRange(plan, t)}</dd></div><div><dt>{t("Included SMS")}</dt><dd>{plan.includedSms == null ? t("Unlimited") : `${plan.includedSms.toLocaleString()} ${t("per {interval}", { interval: t(billingPeriodUnit(plan.billingInterval)) })}`}</dd></div></dl>
          <div className="platform-plan-client-features"><strong>{t("Included features")}</strong>{featureSummary(plan.features, plan.tierName, featureOptions).length ? <ul>{featureSummary(plan.features, plan.tierName, featureOptions).map((feature) => <li key={feature}>{feature}</li>)}</ul> : <span>{t("No additional features")}</span>}</div>
        </> : <dl className="platform-plan-client-limits"><div><dt>{t("Pool amount")}</dt><dd>{poolRange(plan, t)}</dd></div><div><dt>{t("Cycle frequency")}</dt><dd>{t(frequencyLabel(plan.cycleFrequency))}</dd></div><div><dt>{t("Participants")}</dt><dd>{plan.participantLimit == null ? t("Unlimited") : t("Up to {count}", { count: plan.participantLimit })}</dd></div><div><dt>{t("Included SMS")}</dt><dd>{plan.includedSms == null ? t("Unlimited") : `${plan.includedSms.toLocaleString()} ${t("per cycle")}`}</dd></div></dl>}
      </article>)}</div> : <EmptyState title={t("No active plans to preview")}>{t("Activate a plan to see how it will appear to organizations.")}</EmptyState>}
    </SectionCard>
    {selectedPlan && <Dialog placement="right" className="platform-plan-detail-dialog" title={t("{name} plan", { name: selectedPlan.tierName ?? selectedPlan.name })} description={selectedPlan.productCode === "EDIR" ? t("{billing} billing", { billing: t(billingLabel(selectedPlan.billingInterval)) }) : t("{frequency} cycle", { frequency: t(frequencyLabel(selectedPlan.cycleFrequency)) })} onClose={() => setSelectedPlan(null)}>
      <div className="platform-plan-detail-top-actions">
        <Button type="button" variant="secondary" onClick={() => { const plan = selectedPlan; setSelectedPlan(null); openEdit(plan); }}>{t("Edit")}</Button>
        <Button type="button" variant="ghost" onClick={() => { setStatusTarget(selectedPlan); setSelectedPlan(null); setError(""); }}>{selectedPlan.status === "ACTIVE" ? t("Archive") : t("Activate")}</Button>
      </div>
      <dl className="ui-config-grid platform-plan-detail-grid">
        <div><dt>{t("Price")}</dt><dd>{money(selectedPlan.priceEtb, t)}{selectedPlan.productCode === "EDIR" ? ` ${t("per {interval}", { interval: t(billingPeriodUnit(selectedPlan.billingInterval)) })}` : ` ${t("per cycle")}`}</dd></div>
        {selectedPlan.productCode === "EDIR" ? <>
          <div><dt>{t("Maximum active memberships")}</dt><dd>{memberRange(selectedPlan, t)}</dd></div><div><dt>{t("Maximum EDIR age")}</dt><dd>{tenureRange(selectedPlan, t)}</dd></div>
          <div><dt>{t(includedSmsLabel(selectedPlan.billingInterval))}</dt><dd>{selectedPlan.includedSms == null ? t("Unlimited") : selectedPlan.includedSms.toLocaleString()}</dd></div>
        </> : <>
          <div><dt>{t("Maximum pool amount")}</dt><dd>{poolRange(selectedPlan, t)}</dd></div><div><dt>{t("Maximum participants")}</dt><dd>{selectedPlan.participantLimit == null ? t("Unlimited") : t("Up to {count}", { count: selectedPlan.participantLimit })}</dd></div>
          <div><dt>{t("Included SMS per cycle")}</dt><dd>{selectedPlan.includedSms == null ? t("Unlimited") : selectedPlan.includedSms.toLocaleString()}</dd></div>
        </>}
        <div><dt>{t("Status")}</dt><dd><StatusBadge status={selectedPlan.status} label={selectedPlan.status === "ACTIVE" ? t("Active") : t("Archived")} /></dd></div>
        {selectedPlan.description && <div className="platform-plan-detail-description"><dt>{t("Plan details")}</dt><dd>{selectedPlan.description}</dd></div>}
      </dl>
      {selectedPlan.productCode === "EDIR" && <section className="platform-plan-detail-features"><h3>{t("Included features")}</h3>{featureSummary(selectedPlan.features, selectedPlan.tierName, featureOptions).length ? <ul>{featureSummary(selectedPlan.features, selectedPlan.tierName, featureOptions).map((feature) => <li key={feature}>{t(feature)}</li>)}</ul> : <p>{t("No included features selected.")}</p>}</section>}
      <section className="platform-plan-subscribers" aria-labelledby="platform-plan-subscribers-heading">
        <header><h3 id="platform-plan-subscribers-heading">{t("Subscribed organizations")}</h3>{!subscribersLoading && !subscribersError && <span>{subscribers.length}</span>}</header>
        {subscribersLoading ? <LoadingState label={t("Loading subscriptions...")} />
          : subscribersError ? <p className="ui-form-error" role="alert">{subscribersError}</p>
            : subscribers.length === 0 ? <p className="ui-muted">{t("No organizations are currently subscribed to this plan.")}</p>
              : <>
                <DataTable caption={t("Organizations subscribed to this plan")}>
                  <thead><tr><th scope="col">{t("Organization")}</th><th scope="col">{t("Subscribed date")}</th></tr></thead>
                  <tbody>{visibleSubscribers.map((subscriber) => {
                    const scopeLabel = subscriber.cycleName;
                    return <tr key={subscriber.subscriptionId}>
                      <td><strong>{subscriber.organizationName}</strong>{scopeLabel && <small className="platform-plan-subscriber-scope">{scopeLabel}</small>}</td>
                      <td>{subscriptionDate(subscriber.startedAt, t.locale)}</td>
                    </tr>;
                  })}</tbody>
                </DataTable>
                <Pagination
                  currentPage={subscriberPage}
                  totalPages={subscriberPageCount}
                  totalItems={subscribers.length}
                  pageSize={subscriberPageSize}
                  pageSizeOptions={[5, 10, 20, 50]}
                  onPageChange={setSubscriberPage}
                  onPageSizeChange={(size) => { setSubscriberPageSize(size); setSubscriberPage(1); }}
                />
              </>}
      </section>
      <div className="ui-dialog-footer platform-plan-detail-actions">
        {selectedPlan.createdByUserId && <Button type="button" variant="ghost" onClick={() => { setDeleteTarget(selectedPlan); setSelectedPlan(null); setError(""); }}>{t("Delete")}</Button>}
      </div>
    </Dialog>}
    {editorOpen && <Dialog size="wide" className="platform-plan-editor-dialog" title={editing ? t("Edit {tier} plan", { tier: editing.tierName ?? t("plan") }) : t("Create {product} plan", { product })} description={product === "EDIR" ? editorStep === 1 ? t("Step 1 of 2 · Set pricing and membership limits.") : t("Step 2 of 2 · Choose the features included in this EDIR plan.") : t("Set the cycle price by pool amount, frequency and participant capacity.")} busy={busy} onClose={() => !busy && setEditorOpen(false)}>
      {error && <Notice tone="error">{error}</Notice>}
      {product === "EDIR" && <div className="platform-plan-step-indicator" aria-label={t("Step {step} of 2", { step: editorStep })}><span className={editorStep === 1 ? "is-current" : "is-complete"}>1 <small>{t("Plan details")}</small></span><i /><span className={editorStep === 2 ? "is-current" : ""}>2 <small>{t("Included features")}</small></span></div>}
      <form id="platform-plan-editor-form" ref={planFormRef} className="ui-form platform-plan-form" onSubmit={(event) => void save(event)}>
        {(product === "EQUB" || editorStep === 1) && <div className="platform-plan-form-grid">
          <Field id="platform-plan-tier" label={t("Tier name")} required><Select required value={draft.tierName} onChange={(event) => setDraft((v) => ({ ...v, tierName: event.target.value, ...(product === "EDIR" ? { features: defaultEdirFeatures(event.target.value) } : {}) }))}>{(product === "EDIR" ? ["Basic", "Standard", "Premium"] : ["Basic", "Basic / Standard", "Standard", "Premium", "Premium Enterprise"]).map((tier) => <option key={tier} value={tier}>{tier}</option>)}</Select></Field>
          <Field id="platform-plan-description" label={t("Plan details")}><Input maxLength={500} value={draft.description} onChange={(event) => setDraft((v) => ({ ...v, description: event.target.value }))} /></Field>
          {product === "EDIR" && <Field id="platform-plan-interval" label={t("Billing interval")} required><Select value={draft.billingInterval} onChange={(event) => setDraft((v) => ({ ...v, billingInterval: event.target.value as Interval }))}>{EDIR_BILLING_INTERVALS.map((interval) => <option key={interval} value={interval}>{t(billingIntervalLabel(interval))}</option>)}</Select></Field>}
          <Field id="platform-plan-price" label={product === "EDIR" ? t(priceFieldLabel(draft.billingInterval)) : t("Price (ETB per cycle)")} required><Input required type="number" min="0" step="0.01" inputMode="decimal" value={draft.priceEtb} onChange={(event) => setDraft((v) => ({ ...v, priceEtb: event.target.value }))} /></Field>
          <Field id="platform-plan-capacity" label={t(product === "EDIR" ? "Maximum active memberships" : "Maximum participants")} hint={t("Leave blank for unlimited capacity.")}><Input type="number" min="1" max="100000" step="1" value={draft.capacity} onChange={(event) => setDraft((v) => ({ ...v, capacity: event.target.value }))} /></Field>
          {product === "EQUB" && <>
            <Field id="platform-plan-max-pool" label={t("Maximum pool amount (ETB)")} hint={t("Leave blank for no upper limit.")}><Input type="number" min="0" step="0.01" value={draft.maxPoolEtb} onChange={(event) => setDraft((v) => ({ ...v, maxPoolEtb: event.target.value }))} /></Field>
            <Field id="platform-plan-frequency" label={t("Cycle frequency")} required><Select value={draft.cycleFrequency} onChange={(event) => setDraft((v) => ({ ...v, cycleFrequency: event.target.value as Frequency }))}><option value="MONTHLY_BIWEEKLY">{t("Monthly / bi-weekly")}</option><option value="DAILY_WEEKLY">{t("Daily / weekly")}</option><option value="CUSTOM">{t("Custom")}</option></Select></Field>
          </>}
          {product === "EDIR" && <>
            <Field id="platform-plan-tenure-max" label={t("Maximum EDIR age (years)")} hint={t("Leave blank for no upper limit.")}><Input type="number" min="0" max="200" step="1" value={draft.maxTenureYears} onChange={(event) => setDraft((v) => ({ ...v, maxTenureYears: event.target.value }))} /></Field>
          </>}
          <Field id="platform-plan-included-sms" label={t(product === "EQUB" ? "Included SMS per cycle" : includedSmsLabel(draft.billingInterval))} required={product === "EQUB"}><Input type="number" min="0" step="1" required={product === "EQUB"} value={draft.includedSms} onChange={(event) => setDraft((v) => ({ ...v, includedSms: event.target.value }))} /></Field>
        </div>}
        {product === "EDIR" && editorStep === 2 && <div className="platform-plan-feature-editor">
          <h3>{t("Included features")}</h3>
          <div className="platform-plan-feature-options">
            {featureOptions.map(({ key, label }) => <label className="platform-plan-feature-toggle" key={key}><input type="checkbox" checked={draft.features[key]} onChange={(event) => setDraft((v) => ({ ...v, features: { ...v.features, [key]: event.target.checked } }))} /><span>{t(label)}</span></label>)}
          </div>
        </div>}
      </form>
      <div className="ui-dialog-footer">
        {product === "EDIR" && editorStep === 2 && <Button type="button" variant="secondary" disabled={busy} onClick={() => setEditorStep(1)}>{t("Back")}</Button>}
        <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditorOpen(false)}>{t("Cancel")}</Button>
        {product === "EDIR" && editorStep === 1 ? <Button type="button" disabled={busy} onClick={(event) => { event.preventDefault(); event.stopPropagation(); continueToFeatures(); }}>{t("Continue")}</Button> : <Button type="submit" form="platform-plan-editor-form" disabled={busy}>{busy ? t("Saving...") : editing ? t("Save changes") : t("Create plan")}</Button>}
      </div>
    </Dialog>}
    {statusTarget && <Dialog title={statusTarget.status === "ACTIVE" ? t("Archive plan?") : t("Activate plan?")} description={statusTarget.name} busy={busy} onClose={() => !busy && setStatusTarget(null)}>
      <p>{statusTarget.status === "ACTIVE" ? t("This plan will no longer be offered for new subscriptions. Existing subscriptions are not changed.") : t("This plan will be available for new subscriptions again.")}</p>
      <div className="ui-dialog-footer"><Button type="button" variant="ghost" disabled={busy} onClick={() => setStatusTarget(null)}>{t("Cancel")}</Button><Button type="button" disabled={busy} onClick={() => void changeStatus()}>{statusTarget.status === "ACTIVE" ? t("Archive plan") : t("Activate plan")}</Button></div>
    </Dialog>}
    {deleteTarget && <Dialog title={t("Delete plan?")} description={deleteTarget.tierName ?? t("Subscription plan")} busy={busy} onClose={() => !busy && setDeleteTarget(null)}>
      <p>{t("This permanently removes the plan from the catalog. This action cannot be undone.")}</p>
      <div className="ui-dialog-footer"><Button type="button" variant="ghost" disabled={busy} onClick={() => setDeleteTarget(null)}>{t("Cancel")}</Button><Button type="button" disabled={busy} onClick={() => void deletePlan()}>{busy ? t("Deleting...") : t("Delete plan")}</Button></div>
    </Dialog>}
  </div>;
}
