"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Button, DataTable, DirectoryToolbar, EmptyState, Field, Input, LoadingState, Notice, Pagination, SectionCard, Select, StatusBadge, Toast } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";

type Product = "EDIR" | "EQUB";
type Interval = "MONTHLY" | "YEARLY" | "PER_CYCLE";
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
  billingInterval: Interval; priceEtb: string; minMemberCount: number | null; memberLimit: number | null;
  minPoolEtb: string | null; maxPoolEtb: string | null; participantLimit: number | null; cycleFrequency: Frequency | null;
  minTenureYears: number | null; maxTenureYears: number | null; includedSms: number | null; extraSmsPriceEtb: string | null;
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
  minMemberCount: string; capacity: string; minPoolEtb: string; maxPoolEtb: string; cycleFrequency: Frequency;
  minTenureYears: string; maxTenureYears: string; includedSms: string; extraSmsPriceEtb: string;
  features: EdirFeatures;
};
const defaultTier = (product: Product) => product === "EDIR" ? "Basic" : "Basic";
const edirTierMinimums: Record<string, { members: number; tenure: number }> = { Basic: { members: 1, tenure: 0 }, Standard: { members: 101, tenure: 4 }, Premium: { members: 351, tenure: 15 } };
function defaultEdirFeatures(tier: string): EdirFeatures {
  const standard = tier === "Standard" || tier === "Premium", premium = tier === "Premium";
  return { duesAndFines: true, fullTreasury: standard, multiAccountTreasury: premium, penaltyAndRegularFeeTracking: true, deathPayoutTracking: true,
    assetMaintenanceTracking: standard, interEdirLiabilityInvoices: premium, budgetForecasting: premium,
    monthlyCollectionReports: true, assemblyReports: standard, customCommitteeReports: premium,
    basicAuditHistory: true, immutableFinancialHistory: standard, forensicAuditHistory: premium,
    selfServiceImport: !standard, assistedImport: standard, basicSms: true, duesAndMourningAlerts: standard,
    urgentFuneralBroadcasts: premium, customSenderId: premium, auditRetentionDays: premium ? null : standard ? 365 : 30 };
}
const blankDraft = (product: Product): Draft => ({ tierName: defaultTier(product), description: "", billingInterval: product === "EDIR" ? "MONTHLY" : "PER_CYCLE", priceEtb: "", minMemberCount: product === "EDIR" ? String(edirTierMinimums[defaultTier(product)]!.members) : "", capacity: "", minPoolEtb: "", maxPoolEtb: "", cycleFrequency: "MONTHLY_BIWEEKLY", minTenureYears: product === "EDIR" ? String(edirTierMinimums[defaultTier(product)]!.tenure) : "", maxTenureYears: "", includedSms: "", extraSmsPriceEtb: "", features: defaultEdirFeatures(defaultTier(product)) });

async function readApiError(response: Response) {
  const payload = await response.json().catch(() => null) as { message?: unknown } | null;
  return typeof payload?.message === "string" ? payload.message : "The request could not be completed. Please try again.";
}
const nullableNumber = (value: string) => value.trim() === "" ? null : Number(value);
const nullableAmount = (value: string) => value.trim() === "" ? null : value.trim();
function billingLabel(interval: Interval) { return interval === "PER_CYCLE" ? "Per cycle" : interval === "YEARLY" ? "Yearly" : "Monthly"; }
function frequencyLabel(frequency: Frequency | null) { return frequency === "DAILY_WEEKLY" ? "Daily / weekly" : frequency === "CUSTOM" ? "Custom" : frequency === "MONTHLY_BIWEEKLY" ? "Monthly / bi-weekly" : "-"; }
function money(value: string | null) { return value == null ? "Unlimited" : `ETB ${Number(value).toLocaleString("en-ET", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`; }
function poolRange(plan: Plan) {
  const min = Number(plan.minPoolEtb ?? 0), max = plan.maxPoolEtb == null ? Number.POSITIVE_INFINITY : Number(plan.maxPoolEtb);
  if (min === 0 && Number.isFinite(max) && max < 100000) return "Below ETB 100,000";
  if (!Number.isFinite(max)) return `Above ${money(plan.minPoolEtb)}`;
  return `${money(plan.minPoolEtb)} – ${money(plan.maxPoolEtb)}`;
}
function memberRange(plan: Plan) {
  const min = plan.minMemberCount, max = plan.memberLimit;
  if (min == null && max == null) return "Unlimited";
  if (min == null) return `Up to ${max}`;
  if (max == null) return `${min.toLocaleString()}+`;
  return `${min.toLocaleString()} – ${max.toLocaleString()}`;
}
function subscriptionDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "Africa/Addis_Ababa" }).format(date);
}
function tenureRange(plan: Plan) {
  if (plan.minTenureYears == null && plan.maxTenureYears == null) return "-";
  if (plan.minTenureYears != null && plan.maxTenureYears == null) return `${plan.minTenureYears}+ years`;
  return `${plan.minTenureYears ?? 0} – ${plan.maxTenureYears} years`;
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
  const [plans, setPlans] = useState<Plan[]>([]);
  const [featureOptions, setFeatureOptions] = useState<{ key: keyof Omit<EdirFeatures, "auditRetentionDays">; label: string }[]>([]);
  const [product, setProduct] = useState<Product>("EDIR");
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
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
      const [plansResponse, featuresResponse] = await Promise.all([
        fetch("/api/platform/subscription-plans", { credentials: "same-origin", cache: "no-store" }),
        fetch("/api/platform/subscription-plans/feature-catalog", { credentials: "same-origin", cache: "no-store" }),
      ]);
      if (!plansResponse.ok) throw new Error(await readApiError(plansResponse));
      if (!featuresResponse.ok) throw new Error(await readApiError(featuresResponse));
      const [value, features] = await Promise.all([plansResponse.json(), featuresResponse.json()]) as [Plan[], { key: keyof Omit<EdirFeatures, "auditRetentionDays">; label: string }[]];
      setPlans(Array.isArray(value) ? value : []);
      setFeatureOptions(Array.isArray(features) ? features : []);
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
      if (product === "EDIR") return (a.billingInterval === "MONTHLY" ? 0 : 1) - (b.billingInterval === "MONTHLY" ? 0 : 1);
      const byPool = Number(a.minPoolEtb ?? 0) - Number(b.minPoolEtb ?? 0);
      if (byPool) return byPool;
      return (a.cycleFrequency === "MONTHLY_BIWEEKLY" ? 0 : a.cycleFrequency === "DAILY_WEEKLY" ? 1 : 2)
        - (b.cycleFrequency === "MONTHLY_BIWEEKLY" ? 0 : b.cycleFrequency === "DAILY_WEEKLY" ? 1 : 2);
    }), [plans, product, statusFilter, search]);
  const clientPlans = visible.filter((plan) => plan.status === "ACTIVE");

  function openCreate() { setEditing(null); setDraft(blankDraft(product)); setEditorStep(1); setError(""); setEditorOpen(true); }
  function openEdit(plan: Plan) {
    setEditing(plan); setProduct(plan.productCode);
    setDraft({ tierName: plan.tierName ?? defaultTier(plan.productCode), description: plan.description ?? "", billingInterval: plan.billingInterval, priceEtb: plan.priceEtb,
      minMemberCount: String(plan.minMemberCount ?? ""), capacity: String(plan.productCode === "EDIR" ? plan.memberLimit ?? "" : plan.participantLimit ?? ""),
      minPoolEtb: plan.minPoolEtb ?? "", maxPoolEtb: plan.maxPoolEtb ?? "", cycleFrequency: plan.cycleFrequency ?? "MONTHLY_BIWEEKLY",
      minTenureYears: String(plan.minTenureYears ?? ""), maxTenureYears: String(plan.maxTenureYears ?? ""), includedSms: String(plan.includedSms ?? ""), extraSmsPriceEtb: plan.extraSmsPriceEtb ?? "", features: normalizeFeatures(plan.features, plan.tierName ?? "Basic") });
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
      ? `EDIR ${tierName} ${draft.billingInterval === "YEARLY" ? "Yearly" : "Monthly"}`
      : `EQUB ${tierName} ${draft.minPoolEtb || "0"}-${draft.maxPoolEtb || "unlimited"} ${frequencyLabel(draft.cycleFrequency)}`;
    const payload = {
      productCode, tierName: tierName || null, name: planName, description: draft.description.trim() || undefined,
      billingInterval: edir ? draft.billingInterval : "PER_CYCLE", priceEtb: draft.priceEtb,
      minMemberCount: nullableNumber(draft.minMemberCount), memberLimit: edir ? nullableNumber(draft.capacity) : null,
      minPoolEtb: edir ? null : nullableAmount(draft.minPoolEtb), maxPoolEtb: edir ? null : nullableAmount(draft.maxPoolEtb),
      participantLimit: edir ? null : nullableNumber(draft.capacity), cycleFrequency: edir ? null : draft.cycleFrequency,
      minTenureYears: edir ? nullableNumber(draft.minTenureYears) : null, maxTenureYears: edir ? nullableNumber(draft.maxTenureYears) : null,
      includedSms: edir ? nullableNumber(draft.includedSms) : null, extraSmsPriceEtb: edir ? nullableAmount(draft.extraSmsPriceEtb) : null,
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
    {error && !editorOpen && !statusTarget && <Notice tone="error">{error}</Notice>}
    {toast && <Toast message={toast} onDismiss={() => setToast("")} />}
    <div className="platform-plan-tabs" role="tablist" aria-label="Plan product">
      {(["EDIR", "EQUB"] as const).map((item) => <button type="button" role="tab" aria-selected={product === item} className={product === item ? "is-active" : ""} key={item} onClick={() => { setProduct(item); setStatusFilter("ACTIVE"); }}>{item === "EDIR" ? "EDIR monthly and yearly" : "EQUB per cycle"}</button>)}
      <Button className="platform-plan-create-button" onClick={openCreate} disabled={loading}>Create plan</Button>
    </div>
    <SectionCard title={product === "EDIR" ? "EDIR plan tiers" : "EQUB cycle pricing matrix"}>
      <div className="platform-plan-toolbar"><DirectoryToolbar search={search} onSearchChange={setSearch} searchPlaceholder="Search plans" filters={[{ id: "plan-status", label: "Status", value: statusFilter, onChange: setStatusFilter, allLabel: "All statuses", options: [{ value: "ACTIVE", label: "Active" }, { value: "ARCHIVED", label: "Archived" }] }]} onClearFilters={() => setStatusFilter("ALL")} idPrefix="platform-plans" /></div>
      {loading ? <LoadingState label="Loading subscription plans..." /> : visible.length ? <div className="ui-table-scroll"><table className={`ui-table platform-plan-table platform-plan-table--${product.toLocaleLowerCase()}`}>
        <thead><tr>{product === "EDIR" ? <><th>Plan tier</th><th>Billing</th><th>Price</th><th>Active membership range</th><th>EDIR age</th><th>SMS per month</th></> : <><th>Recommended tier</th><th>Pool amount</th><th>Cycle frequency</th><th>Price per cycle</th><th>Participants</th></>}<th>Status</th></tr></thead>
        <tbody>{visible.map((plan) => <tr key={plan.planId} className={selectedPlan?.planId === plan.planId ? "is-selected" : ""} role="button" tabIndex={0} aria-label={`View ${plan.tierName ?? plan.name} plan details`} aria-expanded={selectedPlan?.planId === plan.planId} onClick={() => setSelectedPlan(plan)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedPlan(plan); } }}>
          {product === "EDIR" ? <><td><strong>{plan.tierName ?? "-"}</strong>{plan.description && <small className="platform-plan-description">{plan.description}</small>}</td><td>{billingLabel(plan.billingInterval)}</td><td><strong>{money(plan.priceEtb)}</strong></td><td>{memberRange(plan)}</td><td>{tenureRange(plan)}</td><td>{plan.includedSms == null ? "-" : `${plan.includedSms.toLocaleString()} included${plan.extraSmsPriceEtb ? `; ${money(plan.extraSmsPriceEtb)}/extra` : ""}`}</td></>
            : <><td><strong>{plan.tierName ?? "-"}</strong>{plan.description && <small className="platform-plan-description">{plan.description}</small>}</td><td>{poolRange(plan)}</td><td>{frequencyLabel(plan.cycleFrequency)}</td><td><strong>{money(plan.priceEtb)}</strong></td><td>{plan.participantLimit == null ? "Unlimited" : `${plan.minMemberCount ?? 1} to ${plan.participantLimit}`}</td></>}
          <td><StatusBadge status={plan.status} label={plan.status === "ACTIVE" ? "Active" : "Archived"} /></td>
        </tr>)}</tbody>
      </table></div> : <EmptyState title={search || statusFilter !== "ALL" ? "No matching plans" : `No ${product} plan templates`}>{search || statusFilter !== "ALL" ? "Try changing the search or status filter." : "The pricing templates from the specification will appear here after the subscription plan migration is applied."}</EmptyState>}
    </SectionCard>
    <SectionCard title="Client view preview" description="Active plans displayed as organization-facing pricing cards.">
      {clientPlans.length ? <div className="platform-plan-client-grid">{clientPlans.map((plan) => <article className="platform-plan-client-card" data-tier={(plan.tierName ?? "").toLocaleLowerCase().replaceAll(" ", "-")} key={plan.planId}>
        <div className="platform-plan-client-card-heading"><div className="platform-plan-client-kicker"><span>{plan.productCode} PLAN</span><span className="platform-plan-client-tier">{plan.tierName ?? "Plan"}</span></div><h3>{plan.tierName ?? plan.name}</h3></div>
        <div className="platform-plan-client-price"><strong>{money(plan.priceEtb)}</strong><span>{plan.productCode === "EDIR" ? `per ${plan.billingInterval === "YEARLY" ? "year" : "month"}` : "per cycle"}</span></div>
        {plan.description && <p className="platform-plan-client-description">{plan.description}</p>}
        {plan.productCode === "EDIR" ? <>
          <dl className="platform-plan-client-limits"><div><dt>Active memberships</dt><dd>{memberRange(plan)}</dd></div><div><dt>EDIR age</dt><dd>{tenureRange(plan)}</dd></div><div><dt>Included SMS</dt><dd>{plan.includedSms == null ? "Not included" : `${plan.includedSms.toLocaleString()} per month`}</dd></div>{plan.extraSmsPriceEtb && <div><dt>Additional SMS</dt><dd>{money(plan.extraSmsPriceEtb)} each</dd></div>}</dl>
          <div className="platform-plan-client-features"><strong>Included features</strong>{featureSummary(plan.features, plan.tierName, featureOptions).length ? <ul>{featureSummary(plan.features, plan.tierName, featureOptions).map((feature) => <li key={feature}>{feature}</li>)}</ul> : <span>No additional features</span>}</div>
        </> : <dl className="platform-plan-client-limits"><div><dt>Pool amount</dt><dd>{poolRange(plan)}</dd></div><div><dt>Cycle frequency</dt><dd>{frequencyLabel(plan.cycleFrequency)}</dd></div><div><dt>Participants</dt><dd>{plan.participantLimit == null ? "Unlimited" : `${plan.minMemberCount ?? 1} to ${plan.participantLimit}`}</dd></div></dl>}
      </article>)}</div> : <EmptyState title="No active plans to preview">Activate a plan to see how it will appear to organizations.</EmptyState>}
    </SectionCard>
    {selectedPlan && <Dialog placement="right" className="platform-plan-detail-dialog" title={(selectedPlan.tierName ?? selectedPlan.name) + " plan"} description={selectedPlan.productCode === "EDIR" ? billingLabel(selectedPlan.billingInterval) + " billing" : frequencyLabel(selectedPlan.cycleFrequency) + " cycle"} onClose={() => setSelectedPlan(null)}>
      <div className="platform-plan-detail-top-actions">
        <Button type="button" variant="secondary" onClick={() => { const plan = selectedPlan; setSelectedPlan(null); openEdit(plan); }}>Edit</Button>
        <Button type="button" variant="ghost" onClick={() => { setStatusTarget(selectedPlan); setSelectedPlan(null); setError(""); }}>{selectedPlan.status === "ACTIVE" ? "Archive" : "Activate"}</Button>
      </div>
      <dl className="ui-config-grid platform-plan-detail-grid">
        <div><dt>Price</dt><dd>{money(selectedPlan.priceEtb)}{selectedPlan.productCode === "EDIR" ? " per " + (selectedPlan.billingInterval === "YEARLY" ? "year" : "month") : " per cycle"}</dd></div>
        {selectedPlan.productCode === "EDIR" ? <>
          <div><dt>Active membership range</dt><dd>{memberRange(selectedPlan)}</dd></div><div><dt>EDIR age</dt><dd>{tenureRange(selectedPlan)}</dd></div>
          <div><dt>Included SMS per month</dt><dd>{selectedPlan.includedSms == null ? "-" : selectedPlan.includedSms.toLocaleString()}</dd></div>
          <div><dt>Extra SMS price</dt><dd>{selectedPlan.extraSmsPriceEtb ? money(selectedPlan.extraSmsPriceEtb) + " per SMS" : "-"}</dd></div>
        </> : <>
          <div><dt>Pool amount</dt><dd>{poolRange(selectedPlan)}</dd></div><div><dt>Participants</dt><dd>{selectedPlan.participantLimit == null ? "Unlimited" : (selectedPlan.minMemberCount ?? 1) + " to " + selectedPlan.participantLimit}</dd></div>
        </>}
        <div><dt>Status</dt><dd><StatusBadge status={selectedPlan.status} label={selectedPlan.status === "ACTIVE" ? "Active" : "Archived"} /></dd></div>
        {selectedPlan.description && <div className="platform-plan-detail-description"><dt>Plan details</dt><dd>{selectedPlan.description}</dd></div>}
      </dl>
      {selectedPlan.productCode === "EDIR" && <section className="platform-plan-detail-features"><h3>Included features</h3>{featureSummary(selectedPlan.features, selectedPlan.tierName, featureOptions).length ? <ul>{featureSummary(selectedPlan.features, selectedPlan.tierName, featureOptions).map((feature) => <li key={feature}>{feature}</li>)}</ul> : <p>No included features selected.</p>}</section>}
      <section className="platform-plan-subscribers" aria-labelledby="platform-plan-subscribers-heading">
        <header><h3 id="platform-plan-subscribers-heading">Subscribed organizations</h3>{!subscribersLoading && !subscribersError && <span>{subscribers.length}</span>}</header>
        {subscribersLoading ? <p className="ui-muted">Loading subscriptions...</p>
          : subscribersError ? <p className="ui-form-error" role="alert">{subscribersError}</p>
            : subscribers.length === 0 ? <p className="ui-muted">No organizations are currently subscribed to this plan.</p>
              : <>
                <DataTable caption="Organizations subscribed to this plan">
                  <thead><tr><th scope="col">Organization</th><th scope="col">Subscribed date</th></tr></thead>
                  <tbody>{visibleSubscribers.map((subscriber) => {
                    const scopeLabel = subscriber.cycleName;
                    return <tr key={subscriber.subscriptionId}>
                      <td><strong>{subscriber.organizationName}</strong>{scopeLabel && <small className="platform-plan-subscriber-scope">{scopeLabel}</small>}</td>
                      <td>{subscriptionDate(subscriber.startedAt)}</td>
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
        {selectedPlan.createdByUserId && <Button type="button" variant="ghost" onClick={() => { setDeleteTarget(selectedPlan); setSelectedPlan(null); setError(""); }}>Delete</Button>}
      </div>
    </Dialog>}
    {editorOpen && <Dialog size="wide" className="platform-plan-editor-dialog" title={editing ? `Edit ${editing.tierName ?? "plan"}` : `Create ${product} plan`} description={product === "EDIR" ? editorStep === 1 ? "Step 1 of 2 · Set pricing and membership limits." : "Step 2 of 2 · Choose the features included in this EDIR plan." : "Set the cycle price by pool amount, frequency and participant capacity."} busy={busy} onClose={() => !busy && setEditorOpen(false)}>
      {error && <Notice tone="error">{error}</Notice>}
      {product === "EDIR" && <div className="platform-plan-step-indicator" aria-label={`Step ${editorStep} of 2`}><span className={editorStep === 1 ? "is-current" : "is-complete"}>1 <small>Plan details</small></span><i /><span className={editorStep === 2 ? "is-current" : ""}>2 <small>Included features</small></span></div>}
      <form id="platform-plan-editor-form" ref={planFormRef} className="ui-form platform-plan-form" onSubmit={(event) => void save(event)}>
        {(product === "EQUB" || editorStep === 1) && <div className="platform-plan-form-grid">
          <Field id="platform-plan-tier" label="Tier name" required><Select required value={draft.tierName} onChange={(event) => setDraft((v) => ({ ...v, tierName: event.target.value, ...(product === "EDIR" ? { minMemberCount: String(edirTierMinimums[event.target.value]?.members ?? 1), minTenureYears: String(edirTierMinimums[event.target.value]?.tenure ?? 0), features: defaultEdirFeatures(event.target.value) } : {}) }))}>{(product === "EDIR" ? ["Basic", "Standard", "Premium"] : ["Basic", "Basic / Standard", "Standard", "Premium", "Premium Enterprise"]).map((tier) => <option key={tier} value={tier}>{tier}</option>)}</Select></Field>
          <Field id="platform-plan-description" label="Plan details"><Input maxLength={500} value={draft.description} onChange={(event) => setDraft((v) => ({ ...v, description: event.target.value }))} /></Field>
          {product === "EDIR" && <Field id="platform-plan-interval" label="Billing interval" required><Select value={draft.billingInterval} onChange={(event) => setDraft((v) => ({ ...v, billingInterval: event.target.value as Interval }))}><option value="MONTHLY">Monthly</option><option value="YEARLY">Yearly</option></Select></Field>}
          <Field id="platform-plan-price" label={product === "EDIR" ? `Price (ETB per ${draft.billingInterval === "YEARLY" ? "year" : "month"})` : "Price (ETB per cycle)"} required><Input required type="number" min="0" step="0.01" inputMode="decimal" value={draft.priceEtb} onChange={(event) => setDraft((v) => ({ ...v, priceEtb: event.target.value }))} /></Field>
          {product === "EQUB" && <Field id="platform-plan-min-members" label="Minimum participants" hint="Leave blank when there is no lower bound."><Input type="number" min="1" max="100000" step="1" value={draft.minMemberCount} onChange={(event) => setDraft((v) => ({ ...v, minMemberCount: event.target.value }))} /></Field>}
          {product === "EDIR" && <Field id="platform-plan-min-members" label="Minimum active memberships" hint="Leave blank when there is no lower bound."><Input type="number" min="1" max="100000" step="1" value={draft.minMemberCount} onChange={(event) => setDraft((v) => ({ ...v, minMemberCount: event.target.value }))} /></Field>}
          <Field id="platform-plan-capacity" label={product === "EDIR" ? "Maximum active memberships" : "Maximum participants"} hint="Leave blank for unlimited capacity."><Input type="number" min="1" max="100000" step="1" value={draft.capacity} onChange={(event) => setDraft((v) => ({ ...v, capacity: event.target.value }))} /></Field>
          {product === "EQUB" && <>
            <Field id="platform-plan-min-pool" label="Minimum pool amount (ETB)" required><Input required type="number" min="0" step="0.01" value={draft.minPoolEtb} onChange={(event) => setDraft((v) => ({ ...v, minPoolEtb: event.target.value }))} /></Field>
            <Field id="platform-plan-max-pool" label="Maximum pool amount (ETB)" hint="Leave blank for no upper limit."><Input type="number" min="0" step="0.01" value={draft.maxPoolEtb} onChange={(event) => setDraft((v) => ({ ...v, maxPoolEtb: event.target.value }))} /></Field>
            <Field id="platform-plan-frequency" label="Cycle frequency" required><Select value={draft.cycleFrequency} onChange={(event) => setDraft((v) => ({ ...v, cycleFrequency: event.target.value as Frequency }))}><option value="MONTHLY_BIWEEKLY">Monthly / bi-weekly</option><option value="DAILY_WEEKLY">Daily / weekly</option><option value="CUSTOM">Custom</option></Select></Field>
          </>}
          {product === "EDIR" && <>
            <Field id="platform-plan-tenure-min" label="Minimum EDIR age (years)" hint="Leave blank when there is no lower bound."><Input type="number" min="0" max="200" step="1" value={draft.minTenureYears} onChange={(event) => setDraft((v) => ({ ...v, minTenureYears: event.target.value }))} /></Field>
            <Field id="platform-plan-tenure-max" label="Maximum EDIR age (years)" hint="Leave blank for no upper limit."><Input type="number" min="0" max="200" step="1" value={draft.maxTenureYears} onChange={(event) => setDraft((v) => ({ ...v, maxTenureYears: event.target.value }))} /></Field>
            <Field id="platform-plan-included-sms" label="Included SMS per month"><Input type="number" min="0" step="1" value={draft.includedSms} onChange={(event) => setDraft((v) => ({ ...v, includedSms: event.target.value }))} /></Field>
            <Field id="platform-plan-extra-sms" label="Extra SMS price (ETB)"><Input type="number" min="0" step="0.01" value={draft.extraSmsPriceEtb} onChange={(event) => setDraft((v) => ({ ...v, extraSmsPriceEtb: event.target.value }))} /></Field>
          </>}
        </div>}
        {product === "EDIR" && editorStep === 2 && <div className="platform-plan-feature-editor">
          <h3>Included features</h3>
          <div className="platform-plan-feature-options">
            {featureOptions.map(({ key, label }) => <label className="platform-plan-feature-toggle" key={key}><input type="checkbox" checked={draft.features[key]} onChange={(event) => setDraft((v) => ({ ...v, features: { ...v.features, [key]: event.target.checked } }))} /><span>{label}</span></label>)}
          </div>
        </div>}
      </form>
      <div className="ui-dialog-footer">
        {product === "EDIR" && editorStep === 2 && <Button type="button" variant="secondary" disabled={busy} onClick={() => setEditorStep(1)}>Back</Button>}
        <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditorOpen(false)}>Cancel</Button>
        {product === "EDIR" && editorStep === 1 ? <Button type="button" disabled={busy} onClick={(event) => { event.preventDefault(); event.stopPropagation(); continueToFeatures(); }}>Continue</Button> : <Button type="submit" form="platform-plan-editor-form" disabled={busy}>{busy ? "Saving..." : editing ? "Save changes" : "Create plan"}</Button>}
      </div>
    </Dialog>}
    {statusTarget && <Dialog title={statusTarget.status === "ACTIVE" ? "Archive plan?" : "Activate plan?"} description={statusTarget.name} busy={busy} onClose={() => !busy && setStatusTarget(null)}>
      <p>{statusTarget.status === "ACTIVE" ? "This plan will no longer be offered for new subscriptions. Existing subscriptions are not changed." : "This plan will be available for new subscriptions again."}</p>
      <div className="ui-dialog-footer"><Button type="button" variant="ghost" disabled={busy} onClick={() => setStatusTarget(null)}>Cancel</Button><Button type="button" disabled={busy} onClick={() => void changeStatus()}>{statusTarget.status === "ACTIVE" ? "Archive plan" : "Activate plan"}</Button></div>
    </Dialog>}
    {deleteTarget && <Dialog title="Delete plan?" description={deleteTarget.tierName ?? "Subscription plan"} busy={busy} onClose={() => !busy && setDeleteTarget(null)}>
      <p>This permanently removes the plan from the catalog. This action cannot be undone.</p>
      <div className="ui-dialog-footer"><Button type="button" variant="ghost" disabled={busy} onClick={() => setDeleteTarget(null)}>Cancel</Button><Button type="button" disabled={busy} onClick={() => void deletePlan()}>{busy ? "Deleting..." : "Delete plan"}</Button></div>
    </Dialog>}
  </div>;
}
