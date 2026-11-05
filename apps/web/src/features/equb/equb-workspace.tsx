"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { EqubWorkspace, EqubCycle, EqubTemplate, EqubCycleOverview, CurrentPayout, PayoutRecord, EligiblePosition } from "../../../../../packages/contracts/src/equb/index";
import { Button, PageHeader, SectionCard, StatusBadge, Field, Input, Select, Tabs, Notice, EmptyState, LoadingState, DataTable, WorkspaceSetupFields, SummaryMetric, BackLink } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { workspaceFormErrors, workspaceFormPayload, workspaceFormValues } from "../../lib/workspace-form";
import { formatDate } from "../../components/ui/format";
import { CycleParticipants } from "./cycle-participants";
import { CycleContributions } from "./cycle-contributions";
import { CycleExpenses } from "./cycle-expenses";
import { CycleConfiguration, CycleRules } from "./cycle-configuration";
import { CycleList } from "./cycle-list";
import { EqubDemoDashboard } from "./demo-dashboard";
import { PayoutStatus } from "./payout-status";
import { PayoutHistory } from "./payout-history";
import { SpinnerModal } from "./spinner-modal";
import { SellTurnDialog } from "./sell-turn-dialog";
import { TurnTransferHistory } from "./turn-transfer-history";
import { AuthorizationDialog } from "./authorization-dialog";
import { FulfillmentDialog } from "./fulfillment-dialog";
import { equbPath, ruleValue, type EqubView } from "./presentation";
import { equbRequest } from "./request";

type Page<T> = { items: T[]; nextCursor?: string; canCreateWorkspace?: boolean };
function money(amount: string, currency: string) {
  return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(amount));
}
function activityDate(value: string) {
  return new Intl.DateTimeFormat("en-ET", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
export function EqubWorkspaceView({ tenantId, workspaceId, cycleId, cycleStatus = "active", view = "overview" }: { tenantId: string; workspaceId?: string; cycleId?: string; cycleStatus?: "active" | "finished"; view?: EqubView }) {
  const router = useRouter();
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces`;
  const [workspaces, setWorkspaces] = useState<Page<EqubWorkspace>>({ items: [] });
  const [selected, setSelected] = useState<EqubWorkspace>();
  const [cycles, setCycles] = useState<Page<EqubCycle>>({ items: [] });
  const [cyclesFailed, setCyclesFailed] = useState(false);
  const [cycle, setCycle] = useState<EqubCycle>();
  const [cycleOverview, setCycleOverview] = useState<EqubCycleOverview>();
  const [templates, setTemplates] = useState<Page<EqubTemplate>>({ items: [] });
  const [error, setError] = useState(""), [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false), [loaded, setLoaded] = useState(false), [establishing, setEstablishing] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [draftChanged, setDraftChanged] = useState(false);
  
  // Payout feature state
  const [showSpinner, setShowSpinner] = useState(false);
  const [showAuthDialog, setShowAuthDialog] = useState(false);
  const [showFulfillDialog, setShowFulfillDialog] = useState(false);
  const [showSellDialog, setShowSellDialog] = useState(false);
  const [currentPayout, setCurrentPayout] = useState<CurrentPayout | null>(null);
  const [payoutHistory, setPayoutHistory] = useState<PayoutRecord[]>([]);
  const [eligiblePositions, setEligiblePositions] = useState<EligiblePosition[]>([]);
  
  const lock = useRef(false), generation = useRef(0);
  const actions = selected?.allowedActions ?? [];
  const can = (action: string) => actions.includes(action);
  const href = (target: EqubView, id?: string) => equbPath(tenantId, target, selected?.equbWorkspaceId, id);
  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : "EQUB service unavailable."); }
    finally { lock.current = false; setPending(false); }
  }
  async function load() {
    const current = ++generation.current;
    setLoaded(false); setSelected(undefined); setCycle(undefined); setCycleOverview(undefined); setCyclesFailed(false);
    const collection = await equbRequest<Page<EqubWorkspace>>(base);
    if (current !== generation.current) return;
    setWorkspaces(collection);
    const id = workspaceId ?? collection.items[0]?.equbWorkspaceId;
    if (!id) { setLoaded(true); return; }
    // Authorize requested workspaces directly, including those beyond the first collection page.
    const workspace = await equbRequest<EqubWorkspace>(`${base}/${encodeURIComponent(id)}`);
    if (current !== generation.current) return;
    setSelected(workspace);
    const available = workspace.allowedActions ?? [], path = `${base}/${encodeURIComponent(id)}`;
    const results = await Promise.allSettled([
      available.includes("EQUB_CYCLE_READ") ? equbRequest<Page<EqubCycle>>(`${path}/cycles`) : Promise.resolve({ items: [] } as Page<EqubCycle>),
      view === "configuration" && available.includes("EQUB_TEMPLATE_READ") ? equbRequest<Page<EqubTemplate>>(`${path}/templates`) : Promise.resolve({ items: [] } as Page<EqubTemplate>),
      cycleId && available.includes("EQUB_CYCLE_READ") ? equbRequest<EqubCycle>(`${path}/cycles/${encodeURIComponent(cycleId)}`) : Promise.resolve(undefined),
      cycleId && (view === "cycles" || view === "payouts") && available.includes("EQUB_CYCLE_READ") ? equbRequest<EqubCycleOverview>(`${path}/cycles/${encodeURIComponent(cycleId)}/overview`) : Promise.resolve(undefined),
    ]);
    if (current !== generation.current) return;
    if (results[0].status === "fulfilled") setCycles(results[0].value); else { setCyclesFailed(true); setError(results[0].reason.message); }
    if (results[1].status === "fulfilled") setTemplates(results[1].value); else setError(results[1].reason.message);
    if (results[2].status === "fulfilled") setCycle(results[2].value); else setError(results[2].reason.message);
    if (results[3].status === "fulfilled") setCycleOverview(results[3].value); else setError(results[3].reason.message);
    setLoaded(true);
  }
  useEffect(() => {
    if (view === "overview") {
      setLoaded(true);
      return () => { generation.current++; };
    }
    let active = true;
    setPending(true); setError("");
    void load().catch(e => { if (active) setError(e instanceof Error ? e.message : "EQUB service unavailable."); })
      .finally(() => { if (active) setPending(false); });
    return () => { active = false; generation.current++; };
  }, [tenantId, workspaceId, cycleId, view]);
  if (view === "overview") return <div className="ui-workflow equb-workspace"><EqubDemoDashboard /></div>;
  async function establish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, invalid = workspaceFormErrors("EQUB", workspaceFormValues(new FormData(form))); setErrors(invalid);
    if (Object.keys(invalid).length) { form.querySelector<HTMLElement>(`[name="${Object.keys(invalid)[0]}"]`)?.focus(); return; }
    if (lock.current) return;
    lock.current = true; setPending(true); setDialogError(""); const data = new FormData(form);
    try {
      const workspace = await equbRequest<EqubWorkspace>(base, workspaceFormPayload(data));
      setEstablishing(false); router.push(equbPath(tenantId, "overview", workspace.equbWorkspaceId));
    } catch (e) { setDialogError(e instanceof Error ? e.message : "We couldn't establish this EQUB."); }
    finally { lock.current = false; setPending(false); }
  }
  
  const [transferRefreshKey, setTransferRefreshKey] = useState(0);

  const fetchPayoutData = useCallback(async () => {
    if (!cycle || !selected) return;
    try {
      const current = await equbRequest<any>(`${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/current`);
      setCurrentPayout(current);
      
      const history = await equbRequest<any>(`${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/history`);
      setPayoutHistory(history);
      
      const eligible = await equbRequest<any>(`${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/eligible-positions`);
      setEligiblePositions(eligible);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load payout data");
    }
  }, [base, selected?.equbWorkspaceId, cycle?.equbCycleId]);

  useEffect(() => {
    if (view === "payouts" && cycle && selected) {
      void fetchPayoutData();
    }
  }, [view, cycle?.equbCycleId, selected?.equbWorkspaceId, fetchPayoutData]);
  
  // Payout handlers
  const handleSpinnerConfirm = async (position: EligiblePosition) => {
    if (!selected || !cycle) return;
    try {
      const updated = await equbRequest<any>(
        `${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/select-winner`,
        { positionNumber: position.positionNumber, memberId: position.memberId }
      );
      setCurrentPayout(updated);
      setShowSpinner(false);
      setSuccess(`Winner selected: Position #${position.positionNumber} - ${position.memberName}`);
      void fetchPayoutData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to select winner");
    }
  };
  
  const handleAuthorizeApprove = async (notes: string) => {
    if (!selected || !cycle) return;
    try {
      const updated = await equbRequest<any>(
        `${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/authorize`,
        { approved: true, notes: notes || undefined }
      );
      setCurrentPayout(updated);
      setShowAuthDialog(false);
      setSuccess("Payout has been authorized");
      void fetchPayoutData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to authorize payout");
    }
  };
  
  const handleAuthorizeReject = async (notes: string) => {
    if (!selected || !cycle) return;
    try {
      const updated = await equbRequest<any>(
        `${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/authorize`,
        { approved: false, notes }
      );
      setCurrentPayout(updated);
      setShowAuthDialog(false);
      setError("Payout authorization was rejected");
      void fetchPayoutData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record rejection");
    }
  };
  
  const handleFulfillmentConfirm = async (data: {
    paymentMethod: "CASH" | "BANK_TRANSFER" | "MOBILE_MONEY";
    reference?: string;
    evidence?: string;
    notes?: string;
  }) => {
    if (!selected || !cycle) return;
    try {
      const updated = await equbRequest<any>(
        `${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/fulfill`,
        data
      );
      setCurrentPayout(updated);
      setShowFulfillDialog(false);
      setSuccess("Payout fulfillment has been recorded");
      void fetchPayoutData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record fulfillment");
    }
  };
  
  const isContributionView = view === "contributions";
  const isCreate = view === "configuration" && !cycleId;
  const isCycleList = view === "cycles" && !cycleId;
  const canConfigure = can("EQUB_CYCLE_CREATE");
  const viewTitle = isCreate ? "Create cycle"
    : view === "configuration" ? "Configuration"
    : view === "participants" ? "Participants"
    : view === "payouts" ? "Payouts"
    : view === "expenses" ? "Expenses"
    : view === "contributions" ? "Contribution"
    : "Overview";
  const backToCycles = { href: equbPath(tenantId, "cycles", selected?.equbWorkspaceId), label: "Back to cycles" };
  const backLink = cycleId || isCreate ? backToCycles : { href: "/workspaces/equb", label: "Back" };
  return <div className="ui-workflow equb-workspace" aria-busy={pending}>
    <BackLink href={backLink.href} label={backLink.label} />
    <PageHeader
      eyebrow={cycle ? cycle.name : isCycleList ? undefined : selected?.name ?? "EQUB"}
      title={isCycleList ? selected?.name ?? "Cycles" : viewTitle}
      badge={cycle ? <StatusBadge status={cycle.lifecycleStatus} /> : isCycleList ? <span className="ui-count">{cycles.items.length} {cycles.items.length === 1 ? "cycle" : "cycles"}</span> : undefined}
      actions={isCycleList && can("EQUB_CYCLE_CREATE") ? <a className="ui-button ui-button--primary" href={href("configuration")}>Create cycle</a> : undefined}
    />
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(load)}>Try again</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
    {!loaded && !error && <LoadingState label="Loading EQUB workspace..." />}
    {loaded && !selected && !error && <EmptyState title="No EQUB has been established">{workspaces.canCreateWorkspace ? "Establish an EQUB workspace to begin configuring independent cycles." : "An authorized operator must establish a workspace for this organization."}</EmptyState>}
    {selected && loaded && <>
      {(workspaces.items.length > 1 || workspaces.nextCursor) &&<div className="ui-workspace-control"><Field id="equb-workspace" label="EQUB workspace"><Select value={selected.equbWorkspaceId} disabled={pending} onChange={event => router.push(equbPath(tenantId, view, event.target.value))}>{!workspaces.items.some(w => w.equbWorkspaceId === selected.equbWorkspaceId) && <option value={selected.equbWorkspaceId}>{selected.name}</option>}{workspaces.items.map(w => <option key={w.equbWorkspaceId} value={w.equbWorkspaceId}>{w.name}</option>)}</Select></Field>{workspaces.nextCursor && <Button variant="ghost" disabled={pending} onClick={() => void run(async () => { const page = await equbRequest<Page<EqubWorkspace>>(`${base}?cursor=${encodeURIComponent(workspaces.nextCursor!)}`); setWorkspaces({ ...page, canCreateWorkspace: workspaces.canCreateWorkspace, items: [...workspaces.items, ...page.items] }); })}>More workspaces</Button>}</div>}
      {view === "cycles" && (cycleId ? cycle ? <>
        {cycleOverview && <div className="ui-summary">
          <SummaryMetric label="Participants" value={cycleOverview.participants.people} hint={`${cycleOverview.participants.positions} active positions`} />
          <SummaryMetric label="Collected" value={money(cycleOverview.contributions.collectedAmount, cycleOverview.contributions.currency)} hint={`of ${money(cycleOverview.contributions.expectedAmount, cycleOverview.contributions.currency)} expected`} />
          <SummaryMetric label="Outstanding" value={money(cycleOverview.contributions.outstandingAmount, cycleOverview.contributions.currency)} hint={`${cycleOverview.contributions.missedCount} overdue`} />
          <SummaryMetric label="Payouts" value={`${cycleOverview.payouts.fulfilledCount} / ${cycleOverview.payouts.authorizedCount}`} hint={`${money(cycleOverview.payouts.fulfilledAmount, cycleOverview.payouts.currency)} fulfilled`} />
          <SummaryMetric label="Expenses" value={money(cycleOverview.expenses.amount, cycleOverview.expenses.currency)} hint={`${cycleOverview.expenses.count} recorded`} />
        </div>}
        <SectionCard title="Cycle details">
          <dl className="ui-config-grid"><div><dt>Contribution</dt><dd>{money(cycle.snapshot.rules.contributionAmount, cycle.snapshot.rules.currency)} · {ruleValue("frequencyCode", cycle.snapshot.rules.frequencyCode)}</dd></div><div><dt>Start date</dt><dd>{cycle.startsOn ? formatDate(cycle.startsOn) : "Not specified"}</dd></div><div><dt>End date</dt><dd>{cycle.endsOn ? formatDate(cycle.endsOn) : "Not specified"}</dd></div><div><dt>Rule version</dt><dd>v{cycle.snapshot.versionNo}</dd></div><div><dt>Rules source</dt><dd>{cycle.equbTemplateId ? "Saved reusable template" : "Cycle-specific configuration"}</dd></div></dl>
        </SectionCard>
        {cycleOverview && <>
          <SectionCard title="Recent activity">
            {cycleOverview.recentActivities.length ? <ul className="ui-activity-list">{cycleOverview.recentActivities.map((event, index) => <li key={`${event.action}-${event.occurredAt}-${index}`}><span>{event.action.replaceAll("_", " ").toLocaleLowerCase()}</span><time dateTime={event.occurredAt}>{activityDate(event.occurredAt)}</time></li>)}</ul> : <EmptyState title="No recent activity">Recorded cycle activity will appear here.</EmptyState>}
          </SectionCard>
          <SectionCard title="Reconciliation">{cycleOverview.reconciliation.latestStatus ? <dl className="ui-config-grid"><div><dt>Status</dt><dd><StatusBadge status={cycleOverview.reconciliation.latestStatus} /></dd></div><div><dt>Discrepancy</dt><dd>{money(cycleOverview.reconciliation.discrepancyAmount ?? "0", cycleOverview.contributions.currency)}</dd></div></dl> : <EmptyState title="Not reconciled yet">A reconciliation summary will appear after a reconciliation is recorded.</EmptyState>}</SectionCard>
        </>}
      </> : !error && <Notice>You don't have access to this cycle.</Notice> : (!can("EQUB_CYCLE_READ") ? <Notice>You don't have access to cycle records. Contact your administrator.</Notice> : cyclesFailed ? <Notice>Cycle records couldn't be loaded. Use Try again above to refresh this view.</Notice> : <CycleList cycles={cycles.items} selectedTab={cycleStatus} tabHref={tab => equbPath(tenantId, "cycles", selected.equbWorkspaceId, undefined, tab)} cycleHref={item => href("cycles", item.equbCycleId)} />))}

      {view === "participants" && (cycle && can("EQUB_PARTICIPATION_READ") ? <CycleParticipants key={cycle.equbCycleId} tenantId={tenantId} workspaceId={selected.equbWorkspaceId} cycle={cycle} actions={actions} refresh={load} /> : <EmptyState title={cycle ? "Participant access unavailable" : "Choose a cycle"} action={<a className="ui-button ui-button--secondary" href={href("cycles")}>View cycles</a>}>{cycle ? "Contact your administrator for access to this cycle's participants." : "Participants belong to a cycle. Open a cycle from the cycle list to view its roster."}</EmptyState>)}
      {view === "payouts" && cycle && <div className="ui-stack">
        <PayoutStatus
          payout={currentPayout}
          canManage={true}
          canAuthorize={true}
          canFulfill={true}
          onOpenSpinner={() => setShowSpinner(true)}
          onAuthorize={() => setShowAuthDialog(true)}
          onFulfill={() => setShowFulfillDialog(true)}
          onSellTurn={() => setShowSellDialog(true)}
        />
        
        <PayoutHistory
          records={payoutHistory}
          currency="ETB"
        />
        
        <TurnTransferHistory
          key={transferRefreshKey}
          cycleId={cycle.equbCycleId}
          workspaceId={selected.equbWorkspaceId}
          tenantId={tenantId}
          refreshTrigger={transferRefreshKey}
        />
        
        {showSpinner && (
          <SpinnerModal
            isOpen={showSpinner}
            eligiblePositions={eligiblePositions}
            onClose={() => setShowSpinner(false)}
            onConfirm={handleSpinnerConfirm}
            cycleRules={{ selectionMethod: "RANDOM_DRAW" }}
          />
        )}
        
        {showAuthDialog && currentPayout?.winner && (
          <AuthorizationDialog
            isOpen={showAuthDialog}
            winner={currentPayout.winner}
            amount={currentPayout.amount}
            currency={currentPayout.currency}
            period={currentPayout.period}
            onClose={() => setShowAuthDialog(false)}
            onApprove={handleAuthorizeApprove}
            onReject={handleAuthorizeReject}
          />
        )}
        
        {showFulfillDialog && currentPayout?.winner && (
          <FulfillmentDialog
            isOpen={showFulfillDialog}
            winner={currentPayout.winner}
            amount={currentPayout.amount}
            currency={currentPayout.currency}
            period={currentPayout.period}
            onClose={() => setShowFulfillDialog(false)}
            onConfirm={handleFulfillmentConfirm}
          />
        )}

        {showSellDialog && selected && cycle && (
          <SellTurnDialog
            tenantId={tenantId}
            workspaceId={selected.equbWorkspaceId}
            cycleId={cycle.equbCycleId}
            onSuccess={() => {
              setShowSellDialog(false);
              setSuccess("Turn sold and position swapped successfully!");
              setTransferRefreshKey((k) => k + 1);
              void fetchPayoutData();
            }}
            onCancel={() => setShowSellDialog(false)}
            pending={pending}
            onSubmit={async (data) => {
              await run(async () => {
                const updated = await equbRequest<any>(`${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/sell-turn`, data);
                if (updated?.status) {
                  setCurrentPayout(updated);
                }
              });
            }}
          />
        )}
      </div>}
      {isContributionView && (cycle ? (
        <CycleContributions
          key={cycle.equbCycleId}
          tenantId={tenantId}
          workspaceId={selected.equbWorkspaceId}
          cycle={cycle}
        />
      ) : (
        <EmptyState title="Choose a cycle" action={<a className="ui-button ui-button--secondary" href={href("cycles")}>View cycles</a>}>
          Select a cycle from the cycle list to view its contribution activity.
        </EmptyState>
      ))}
      {view === "configuration" && (canConfigure ? (
        <CycleConfiguration
          key={cycle?.equbCycleId ?? "new"}
          path={`${base}/${selected.equbWorkspaceId}`}
          cycle={cycle}
          templates={templates.items}
          actions={actions}
          moreTemplates={templates.nextCursor ? () => run(async () => {
            const page = await equbRequest<Page<EqubTemplate>>(`${base}/${selected.equbWorkspaceId}/templates?cursor=${encodeURIComponent(templates.nextCursor!)}`);
            setTemplates({ ...page, items: [...templates.items, ...page.items] });
          }) : undefined}
          onSaved={saved => router.push(href("cycles", saved.equbCycleId))}
          onDirtyChange={setDraftChanged}
        />
      ) : cycle ? (
        <SectionCard title="Configuration" description={`${cycle.name} · Rule version ${cycle.snapshot.versionNo}`}>
          <CycleRules rules={cycle.snapshot.rules} />
        </SectionCard>
      ) : (
        <EmptyState title="Configuration unavailable">You don't have permission to configure cycles in this workspace.</EmptyState>
      ))}
      {view === "expenses" && (cycle ? (
        <CycleExpenses
          key={cycle.equbCycleId}
          tenantId={tenantId}
          workspaceId={selected.equbWorkspaceId}
          cycle={cycle}
          actions={actions}
        />
      ) : (
        <EmptyState title="Choose a cycle" action={<a className="ui-button ui-button--secondary" href={href("cycles")}>View cycles</a>}>
          Select a cycle from the cycle list to view its expenses.
        </EmptyState>
      ))}
    </>}
    {establishing && <Dialog title="Establish EQUB" description="Create the workspace and record its administrator contact. Cycle rules are configured separately." busy={pending} onClose={() => setEstablishing(false)}>{dialogError && <Notice tone="error">{dialogError}</Notice>}<form noValidate data-equb-establish onSubmit={establish}><fieldset disabled={pending}><WorkspaceSetupFields product="EQUB" idPrefix="workspace" errors={errors} disabled={pending} /><div className="ui-dialog-footer"><Button disabled={pending}>{pending ? "Establishing..." : "Establish EQUB"}</Button></div></fieldset></form></Dialog>}
  </div>;
}
