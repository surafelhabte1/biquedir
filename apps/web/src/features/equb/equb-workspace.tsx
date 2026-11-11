"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { EqubWorkspace, EqubCycle, EqubCycleOverview, CurrentPayout, PayoutRecord, EligiblePosition } from "../../../../../packages/contracts/src/equb/index";
import { Button, PageHeader, SectionCard, StatusBadge, Field, Input, Select, Tabs, Notice, EmptyState, LoadingState, DataTable, WorkspaceSetupFields, SummaryMetric, BackLink } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { workspaceFormErrors, workspaceFormPayload, workspaceFormValues } from "../../lib/workspace-form";
import { formatDate } from "../../components/ui/format";
import { CycleParticipants } from "./cycle-participants";
import { CycleSavings } from "./cycle-savings";
import { CycleExpenses } from "./cycle-expenses";
import { CycleIncome } from "./cycle-income";
import { CycleConfiguration, CycleRules } from "./cycle-configuration";
import { CycleList } from "./cycle-list";
import { EqubDemoDashboard } from "./demo-dashboard";
import { PayoutStatus } from "./payout-status";
import { PayoutHistory } from "./payout-history";
import { PayoutDraw } from "./payout-draw";
import { SellForIncomeDialog } from "./sell-for-income-dialog";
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
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-ET", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
function activityLabel(action: string, resourceType?: string) {
  const subject = (resourceType ?? "").replace(/^EQUB_?/, "").replaceAll("_", " ").trim().toLowerCase();
  const text = action.replace(/^EQUB_/, "").replaceAll("_", " ").trim().toLowerCase();
  const label = text.charAt(0).toUpperCase() + text.slice(1);
  return subject && !text.includes(subject) ? `${label} · ${subject}` : label;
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
  const [error, setError] = useState(""), [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false), [loaded, setLoaded] = useState(false), [establishing, setEstablishing] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [draftChanged, setDraftChanged] = useState(false);
  const [editingConfig, setEditingConfig] = useState(false);

  // Payout feature state
  const [showSellForIncome, setShowSellForIncome] = useState(false);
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
    setLoaded(false); setSelected(undefined); setCycle(undefined); setCycleOverview(undefined); setCyclesFailed(false); setEditingConfig(false);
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
      cycleId && available.includes("EQUB_CYCLE_READ") ? equbRequest<EqubCycle>(`${path}/cycles/${encodeURIComponent(cycleId)}`) : Promise.resolve(undefined),
      cycleId && (view === "cycles" || view === "payouts") && available.includes("EQUB_CYCLE_READ") ? equbRequest<EqubCycleOverview>(`${path}/cycles/${encodeURIComponent(cycleId)}/overview`) : Promise.resolve(undefined),
    ]);
    if (current !== generation.current) return;
    if (results[0].status === "fulfilled") setCycles(results[0].value); else { setCyclesFailed(true); setError(results[0].reason.message); }
    if (results[1].status === "fulfilled") setCycle(results[1].value); else setError(results[1].reason.message);
    if (results[2].status === "fulfilled") setCycleOverview(results[2].value); else setError(results[2].reason.message);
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

  if (view === "overview") return <div className="ui-workflow equb-workspace"><EqubDemoDashboard /></div>;
  
  // Payout handlers
  const handleSpinnerConfirm = async (position: EligiblePosition) => {
    if (!selected || !cycle) return;
    try {
      const updated = await equbRequest<any>(
        `${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/select-winner`,
        { positionNumber: position.positionNumber, memberId: position.memberId }
      );
      setCurrentPayout(updated);
      setSuccess(`Winner selected: Position #${position.positionNumber} - ${position.memberName}`);
      void fetchPayoutData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to select winner");
    }
  };

  const handleSellForIncome = async (data: { buyerPositionNumber: number; buyerMemberId: string; amount: number; notes?: string }) => {
    if (!selected || !cycle) return;
    await run(async () => {
      const updated = await equbRequest<CurrentPayout>(
        `${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/sell-for-income`,
        data,
      );
      setCurrentPayout(updated);
      setShowSellForIncome(false);
      setSuccess(`Round sold for equb income to position #${data.buyerPositionNumber}.`);
      void fetchPayoutData();
    });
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
    paymentMethod: "CASH" | "MOBILE_TRANSFER" | "BRANCH_TRANSFER";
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
  
  const isCreate = view === "configuration" && !cycleId;
  const isCycleList = view === "cycles" && !cycleId;
  const canConfigure = can("EQUB_CYCLE_CREATE");
  const viewTitle = isCreate ? "Create cycle"
    : view === "configuration" ? "Setup"
    : view === "participants" ? "Members"
    : view === "savings" ? "Collections"
    : view === "payouts" ? "Draw"
    : view === "expenses" ? "Expenses"
    : view === "income" ? "Income"
    : "Overview";
  const backToCycles = { href: equbPath(tenantId, "cycles", selected?.equbWorkspaceId), label: "Back to cycles" };
  const backLink = cycleId || isCreate ? backToCycles : { href: "/workspaces/equb", label: "Back" };
  return <div className="ui-workflow equb-workspace" aria-busy={pending}>
    <BackLink href={backLink.href} label={backLink.label} />
    <PageHeader
      eyebrow={cycle ? cycle.name : isCycleList ? undefined : selected?.name ?? "EQUB"}
      title={isCycleList ? selected?.name ?? "Cycles" : viewTitle}
      badge={cycle ? <StatusBadge status={cycle.lifecycleStatus} /> : isCycleList ? <span className="ui-count">{cycles.items.length} {cycles.items.length === 1 ? "cycle" : "cycles"}</span> : undefined}
      actions={isCycleList && can("EQUB_CYCLE_CREATE") ? <a className="ui-button ui-button--primary" href={href("configuration")}>Create cycle</a>
        : view === "configuration" && cycle && canConfigure ? (editingConfig
          ? <Button variant="secondary" onClick={() => setEditingConfig(false)}>Cancel</Button>
          : <Button variant="secondary" onClick={() => setEditingConfig(true)}>Edit</Button>)
        : undefined}
    />
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(load)}>Try again</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
    {!loaded && !error && <LoadingState label="Loading EQUB workspace..." />}
    {loaded && !selected && !error && <EmptyState title="No EQUB has been established">{workspaces.canCreateWorkspace ? "Establish an EQUB workspace to begin configuring independent cycles." : "An authorized operator must establish a workspace for this organization."}</EmptyState>}
    {selected && loaded && <>
      {(workspaces.items.length > 1 || workspaces.nextCursor) &&<div className="ui-workspace-control"><Field id="equb-workspace" label="EQUB workspace"><Select value={selected.equbWorkspaceId} disabled={pending} onChange={event => router.push(equbPath(tenantId, view, event.target.value))}>{!workspaces.items.some(w => w.equbWorkspaceId === selected.equbWorkspaceId) && <option value={selected.equbWorkspaceId}>{selected.name}</option>}{workspaces.items.map(w => <option key={w.equbWorkspaceId} value={w.equbWorkspaceId}>{w.name}</option>)}</Select></Field>{workspaces.nextCursor && <Button variant="ghost" disabled={pending} onClick={() => void run(async () => { const page = await equbRequest<Page<EqubWorkspace>>(`${base}?cursor=${encodeURIComponent(workspaces.nextCursor!)}`); setWorkspaces({ ...page, canCreateWorkspace: workspaces.canCreateWorkspace, items: [...workspaces.items, ...page.items] }); })}>More workspaces</Button>}</div>}
      {view === "cycles" && (cycleId ? cycle ? <>
        {cycleOverview && (() => {
          const rules = cycle.snapshot.rules, currency = rules.currency || cycleOverview.contributions.currency;
          const positions = cycleOverview.participants.positions;
          const payoutPerPerson = Number(rules.contributionAmount || 0) * positions;
          const finishedRounds = cycleOverview.payouts.fulfilledCount;
          const remainingRounds = Math.max(0, positions - finishedRounds);
          return <div className="ui-summary">
            <SummaryMetric label="Members" value={cycleOverview.participants.people} hint={`${positions} active positions`} />
            <SummaryMetric label="Saving per person" value={money(rules.contributionAmount, currency)} hint={`each ${ruleValue("frequencyCode", rules.frequencyCode)}`} />
            <SummaryMetric label="Each person receives" value={money(String(payoutPerPerson), currency)} hint="per winning round" />
            <SummaryMetric label="Collected" value={money(cycleOverview.contributions.collectedAmount, cycleOverview.contributions.currency)} hint={`of ${money(cycleOverview.contributions.expectedAmount, cycleOverview.contributions.currency)} expected`} />
            <SummaryMetric label="Expenses" value={money(cycleOverview.expenses.amount, cycleOverview.expenses.currency)} hint={`${cycleOverview.expenses.count} recorded`} />
            <SummaryMetric label="Equb income" value={money(cycleOverview.income.amount, cycleOverview.income.currency)} hint={`${cycleOverview.income.count} round sale${cycleOverview.income.count === 1 ? "" : "s"}`} />
            <SummaryMetric label="Finished rounds" value={finishedRounds} hint={positions ? `of ${positions} rounds` : "no rounds yet"} />
            <SummaryMetric label="Remaining rounds" value={remainingRounds} hint={remainingRounds ? "still to be paid out" : "all rounds complete"} />
          </div>;
        })()}
        <SectionCard title="Cycle details">
          <dl className="ui-config-grid">
            <div><dt>Saving per round</dt><dd>{money(cycle.snapshot.rules.contributionAmount, cycle.snapshot.rules.currency)} · {ruleValue("frequencyCode", cycle.snapshot.rules.frequencyCode)}</dd></div>
            {cycle.snapshot.rules.meetingDay && <div><dt>Meeting day</dt><dd>{ruleValue("meetingDay", cycle.snapshot.rules.meetingDay)}{cycle.snapshot.rules.meetingTime ? ` at ${cycle.snapshot.rules.meetingTime}` : ""}</dd></div>}
            {cycle.snapshot.rules.venue && <div><dt>Meeting place</dt><dd>{cycle.snapshot.rules.venue}</dd></div>}
            {cycle.snapshot.rules.memberCapacity && <div><dt>Maximum positions</dt><dd>{cycle.snapshot.rules.memberCapacity}</dd></div>}
            <div><dt>Start date</dt><dd>{cycle.startsOn ? formatDate(cycle.startsOn) : "Not specified"}</dd></div>
            <div><dt>Rule version</dt><dd>v{cycle.snapshot.versionNo}</dd></div>
          </dl>
        </SectionCard>
        {cycleOverview && <SectionCard title="Recent activity">
          {cycleOverview.recentActivities.length ? <ul className="ui-activity-list">{cycleOverview.recentActivities.map((event, index) => <li key={`${event.action}-${event.occurredAt}-${index}`}><span>{activityLabel(event.action, event.resourceType)}</span><time dateTime={event.occurredAt}>{activityDate(event.occurredAt)}</time></li>)}</ul> : <EmptyState title="No recent activity">Recorded cycle activity will appear here.</EmptyState>}
        </SectionCard>}
      </> : !error && <Notice>You don't have access to this cycle.</Notice> : (!can("EQUB_CYCLE_READ") ? <Notice>You don't have access to cycle records. Contact your administrator.</Notice> : cyclesFailed ? <Notice>Cycle records couldn't be loaded. Use Try again above to refresh this view.</Notice> : <CycleList cycles={cycles.items} selectedTab={cycleStatus} tabHref={tab => equbPath(tenantId, "cycles", selected.equbWorkspaceId, undefined, tab)} cycleHref={item => href("cycles", item.equbCycleId)} />))}

      {view === "participants" && (cycle && can("EQUB_PARTICIPATION_READ") ? <CycleParticipants key={cycle.equbCycleId} tenantId={tenantId} workspaceId={selected.equbWorkspaceId} cycle={cycle} actions={actions} refresh={load} /> : <EmptyState title={cycle ? "Member access unavailable" : "Choose a cycle"} action={<a className="ui-button ui-button--secondary" href={href("cycles")}>View cycles</a>}>{cycle ? "Contact your administrator for access to this cycle's members." : "Members belong to a cycle. Open a cycle from the cycle list to view its roster."}</EmptyState>)}
      {view === "savings" && (cycle && can("EQUB_SAVING_READ") ? <CycleSavings key={cycle.equbCycleId} tenantId={tenantId} workspaceId={selected.equbWorkspaceId} cycle={cycle} actions={actions} /> : <EmptyState title={cycle ? "Savings access unavailable" : "Choose a cycle"} action={<a className="ui-button ui-button--secondary" href={href("cycles")}>View cycles</a>}>{cycle ? "Ask your administrator for access to this cycle's savings." : "Savings belong to a cycle. Open a cycle from the cycle list to track its savings."}</EmptyState>)}
      {view === "payouts" && cycle && (() => {
        const totalRounds = cycleOverview?.participants.positions;
        const payoutRound = currentPayout ? (currentPayout.status === "FULFILLED" ? currentPayout.period + 1 : currentPayout.period) : 1;
        const potAmount = String(Number(cycle.snapshot.rules.contributionAmount || 0) * (totalRounds ?? 0));
        return <div className="ui-stack">
        <PayoutStatus
          payout={currentPayout}
          totalRounds={totalRounds}
          canManage={true}
          canAuthorize={true}
          canFulfill={true}
          drawSlot={<PayoutDraw
            period={payoutRound}
            eligiblePositions={eligiblePositions}
            canManage={true}
            onConfirmWinner={handleSpinnerConfirm}
            onSellForIncome={() => setShowSellForIncome(true)}
          />}
          onAuthorize={() => setShowAuthDialog(true)}
          onFulfill={() => setShowFulfillDialog(true)}
          onSellTurn={() => setShowSellDialog(true)}
        />

        <div className="equb-payout-tables">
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
        </div>

        {showSellForIncome && (
          <SellForIncomeDialog
            eligiblePositions={eligiblePositions}
            potAmount={potAmount}
            currency={cycle.snapshot.rules.currency || "ETB"}
            pending={pending}
            onCancel={() => setShowSellForIncome(false)}
            onSubmit={handleSellForIncome}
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
      </div>;
      })()}
      {view === "configuration" && ((canConfigure && (isCreate || editingConfig)) ? (
        <CycleConfiguration
          key={cycle?.equbCycleId ?? "new"}
          path={`${base}/${selected.equbWorkspaceId}`}
          cycle={cycle}
          cycles={cycles.items}
          canSubmit={can("EQUB_CYCLE_CONFIGURE")}
          onSaved={saved => { setEditingConfig(false); router.push(href("cycles", saved.equbCycleId)); }}
          onDirtyChange={setDraftChanged}
        />
      ) : cycle ? (
        <SectionCard title="Cycle settings" description={`${cycle.name} · Rule version ${cycle.snapshot.versionNo}`}>
          <CycleRules rules={cycle.snapshot.rules} />
        </SectionCard>
      ) : (
        <EmptyState title="Setup unavailable">You don't have permission to configure cycles in this workspace.</EmptyState>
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
      {view === "income" && (cycle ? (
        <CycleIncome
          key={cycle.equbCycleId}
          tenantId={tenantId}
          workspaceId={selected.equbWorkspaceId}
          cycle={cycle}
        />
      ) : (
        <EmptyState title="Choose a cycle" action={<a className="ui-button ui-button--secondary" href={href("cycles")}>View cycles</a>}>
          Select a cycle from the cycle list to manage its income.
        </EmptyState>
      ))}
    </>}
    {establishing && <Dialog title="Establish EQUB" description="Create the workspace and record its administrator contact. Cycle rules are configured separately." busy={pending} onClose={() => setEstablishing(false)}>{dialogError && <Notice tone="error">{dialogError}</Notice>}<form noValidate data-equb-establish onSubmit={establish}><fieldset disabled={pending}><WorkspaceSetupFields product="EQUB" idPrefix="workspace" errors={errors} disabled={pending} /><div className="ui-dialog-footer"><Button disabled={pending}>{pending ? "Establishing..." : "Establish EQUB"}</Button></div></fieldset></form></Dialog>}
  </div>;
}
