"use client"; import { useT } from "../../i18n/client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { EqubWorkspace, EqubCycle, EqubCycleOverview, CurrentPayout, EligiblePosition } from "../../../../../packages/contracts/src/equb/index";
import { Button, PageHeader, SectionCard, Field, Select, Notice, EmptyState, LoadingState, WorkspaceSetupFields } from "../../components/ui";
import { ContentSkeleton } from "../../components/ui/skeleton";
import { Dialog } from "../../components/ui/dialog";
import { workspaceFormErrors, workspaceFormPayload, workspaceFormValues } from "../../lib/workspace-form";
import { formatDate, money } from "../../components/ui/format";
import { CycleParticipants } from "./cycle-participants";
import { CycleSavings } from "./cycle-savings";
import { PayoutRecords } from "./payout-records";
import { CycleExpenses } from "./cycle-expenses";
import { CycleIncome } from "./cycle-income";
import { ReconciliationAndClose } from "./reconciliation-and-close";
import { CycleList } from "./cycle-list";
import { CycleRequestPanel } from "./cycle-request-panel";
import { EqubSettingsPage } from "./equb-settings";
import { CycleOverviewDashboard } from "./cycle-overview-dashboard";
import { PayoutDraw } from "./payout-draw";
import { SellForIncomeDialog } from "./sell-for-income-dialog";
import { SellTurnDialog } from "./sell-turn-dialog";
import { equbPath, ruleValue, cycleListGroup, type EqubView } from "./presentation";
import { equbRequest } from "./request";
import { AuditLogTable, type AuditLogEntry } from "../audit/audit-log-table";
import { BylawPage } from "../bylaws/bylaw-page";
import { SmsQuotaBanner } from "../workspace/sms-quota-banner";

type Page<T> = { items: T[]; nextCursor?: string; canCreateWorkspace?: boolean };
export function EqubWorkspaceView({ tenantId, workspaceId, cycleId, cycleStatus = "active", view = "overview", memberUserId, hideCycleId }: { tenantId: string; workspaceId?: string; cycleId?: string; cycleStatus?: "active" | "finished"; view?: EqubView; memberUserId?: string; hideCycleId?: string }) { const t = useT();
  const router = useRouter();
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces`;
  const [workspaces, setWorkspaces] = useState<Page<EqubWorkspace>>({ items: [] });
  const [selected, setSelected] = useState<EqubWorkspace>();
  const [cycles, setCycles] = useState<Page<EqubCycle>>({ items: [] });
  const [cyclesFailed, setCyclesFailed] = useState(false);
  const [cycle, setCycle] = useState<EqubCycle>();
  const [currentWorkspaceCycle, setCurrentWorkspaceCycle] = useState<EqubCycle>();
  const [cycleOverview, setCycleOverview] = useState<EqubCycleOverview>();
  const [smsLimitReached, setSmsLimitReached] = useState(false);
  const [error, setError] = useState(""), [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false), [loaded, setLoaded] = useState(false), [establishing, setEstablishing] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [, setEditingConfig] = useState(false);

  // Payout feature state
  const [showSellForIncome, setShowSellForIncome] = useState(false);
  const [showSellDialog, setShowSellDialog] = useState(false);
  const [sellRound, setSellRound] = useState<number | null>(null);
  const [, setCurrentPayout] = useState<CurrentPayout | null>(null);
  // A sale decided by spinning among the registered buyers borrows the draw wheel.
  const [buyerSpin, setBuyerSpin] = useState<{ round: number; entries: EligiblePosition[] } | null>(null);
  const [pickedBuyer, setPickedBuyer] = useState<EligiblePosition | null>(null);
  const [drawRefresh, setDrawRefresh] = useState(0);
  const [auditEvents, setAuditEvents] = useState<AuditLogEntry[]>([]);
  const [auditError, setAuditError] = useState(false);
  
  const lock = useRef(false), generation = useRef(0);
  const actions = selected?.allowedActions ?? [];
  const can = (action: string) => actions.includes(action);
  const href = (target: EqubView, id?: string) => equbPath(tenantId, target, selected?.equbWorkspaceId, id);
  async function run(work: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : t("EQUB service unavailable.")); }
    finally { lock.current = false; setPending(false); }
  }
  async function load() {
    const current = ++generation.current;
    setLoaded(false); setSelected(undefined); setCycle(undefined); setCurrentWorkspaceCycle(undefined); setCycleOverview(undefined); setSmsLimitReached(false); setCyclesFailed(false); setEditingConfig(false);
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
    const needsCurrentCycleCheck = Boolean(cycleId) && (view === "overview" || view === "cycles");
    const results = await Promise.allSettled([
      available.includes("EQUB_CYCLE_READ") ? equbRequest<Page<EqubCycle>>(`${path}/cycles`) : Promise.resolve({ items: [] } as Page<EqubCycle>),
      cycleId && available.includes("EQUB_CYCLE_READ")
        ? equbRequest<EqubCycle>(`${path}/cycles/${encodeURIComponent(cycleId)}`)
        : (view === "overview" || view === "configuration") && available.includes("EQUB_CYCLE_READ")
          ? equbRequest<{ cycle: EqubCycle | null }>(`${path}/current-cycle`).then((result) => result.cycle ?? undefined)
          : Promise.resolve(undefined),
      needsCurrentCycleCheck && available.includes("EQUB_CYCLE_READ")
        ? equbRequest<{ cycle: EqubCycle | null }>(`${path}/current-cycle`).then((result) => result.cycle ?? undefined)
        : Promise.resolve(undefined),
    ]);
    if (current !== generation.current) return;
    if (results[0].status === "fulfilled") setCycles(results[0].value); else { setCyclesFailed(true); setError(results[0].reason.message); }
    if (results[1].status === "fulfilled") setCycle(results[1].value); else setError(results[1].reason.message);
    if (needsCurrentCycleCheck && results[2].status === "fulfilled") setCurrentWorkspaceCycle(results[2].value);
    else if (view === "overview" && !cycleId && results[1].status === "fulfilled") setCurrentWorkspaceCycle(results[1].value);
    const selectedCycle = results[1].status === "fulfilled" ? results[1].value : undefined;
    if (selectedCycle && !memberUserId) {
      try {
        const subscription = await equbRequest<{ subscriptions?: Array<{ cycleId: string | null; plan?: { includedSms: number | null; usage?: { smsRemainingThisCycle?: number | null } } | null }> }>(`/api/platform/tenants/${encodeURIComponent(tenantId)}/subscription?product=EQUB&workspaceId=${encodeURIComponent(id)}`);
        const plan = subscription.subscriptions?.find((item) => item.cycleId === selectedCycle.equbCycleId)?.plan;
        if (current === generation.current) setSmsLimitReached(plan?.includedSms != null && plan.usage?.smsRemainingThisCycle === 0);
      } catch {
        // The dashboard and cycle setup remain usable if subscription details are unavailable.
      }
    }
    if (selectedCycle && (view === "overview" || view === "cycles" || view === "payouts") && available.includes("EQUB_CYCLE_READ")) {
      try {
        const overview = await equbRequest<EqubCycleOverview>(`${path}/cycles/${encodeURIComponent(selectedCycle.equbCycleId)}/overview`);
        if (current !== generation.current) return;
        setCycleOverview(overview);
      } catch (cause) {
        if (current !== generation.current) return;
        setError(cause instanceof Error ? cause.message : t("Unable to load the EQUB overview."));
      }
    }
    setLoaded(true);
  }
  useEffect(() => {
    let active = true;
    setPending(true); setError("");
    void load().catch(e => { if (active) setError(e instanceof Error ? e.message : t("EQUB service unavailable.")); })
      .finally(() => { if (active) setPending(false); });
    return () => { active = false; generation.current++; };
  }, [tenantId, workspaceId, cycleId, view]);
  async function activateCycle() {
    if (!selected || !cycle) return;
    await run(async () => {
      await equbRequest(`${base}/${encodeURIComponent(selected.equbWorkspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}/activate`, {});
      setSuccess(t("Cycle activated. Collections can begin."));
      await load();
    });
  }
  async function establish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, invalid = workspaceFormErrors("EQUB", workspaceFormValues(new FormData(form))); setErrors(invalid);
    if (Object.keys(invalid).length) { form.querySelector<HTMLElement>(`[name="${Object.keys(invalid)[0]}"]`)?.focus(); return; }
    if (lock.current) return;
    lock.current = true; setPending(true); setDialogError(""); const data = new FormData(form);
    try {
      const workspace = await equbRequest<EqubWorkspace>(base, workspaceFormPayload(data));
      setEstablishing(false); router.push(equbPath(tenantId, "overview", workspace.equbWorkspaceId));
    } catch (e) { setDialogError(e instanceof Error ? e.message : t("We couldn't establish this EQUB.")); }
    finally { lock.current = false; setPending(false); }
  }
  

  const fetchPayoutData = useCallback(async () => {
    if (!cycle || !selected) return;
    try {
      const current = await equbRequest<CurrentPayout>(`${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/current`);
      setCurrentPayout(current);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Failed to load payout data"));
    }
  }, [base, selected?.equbWorkspaceId, cycle?.equbCycleId]);

  useEffect(() => {
    if ((view === "payouts" || view === "draw") && cycle && selected) {
      void fetchPayoutData();
    }
  }, [view, cycle?.equbCycleId, selected?.equbWorkspaceId, fetchPayoutData]);

  useEffect(() => {
    if (view === "audit-log" && selected?.equbWorkspaceId) {
      let active = true;
      setPending(true);
      setAuditError(false);
      equbRequest<AuditLogEntry[]>(`${base}/${encodeURIComponent(selected.equbWorkspaceId)}/audit-events`)
        .then((events) => {
          if (active) setAuditEvents(events);
        })
        .catch(() => {
          if (active) setAuditError(true);
        })
        .finally(() => {
          if (active) setPending(false);
        });
      return () => {
        active = false;
      };
    }
  }, [view, selected?.equbWorkspaceId, base]);

  // Payout handlers
  const handleSpinnerConfirm = async (position: EligiblePosition, round: number) => {
    if (!selected || !cycle) return;
    try {
      const updated = await equbRequest<any>(
        `${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/select-winner`,
        { positionNumber: position.positionNumber, memberId: position.memberId, round }
      );
      setCurrentPayout(updated);
      setSuccess(t("Winner selected: Position #{positionNumber} - {memberName}", { positionNumber: position.positionNumber, memberName: position.memberName }));
      // Refresh the draw so the winner leaves the eligible list right away — the winner
      // card holds its own captured copy, so it stays put while the list updates.
      setDrawRefresh(k => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Failed to select winner"));
      // The draw page keeps the round open when the winner was not recorded.
      throw err;
    }
  };

  const handleSellForIncome = async (data: { buyerPositionNumber: number; buyerMemberId: string; amount?: string; notes?: string }) => {
    if (!selected || !cycle) return;
    await run(async () => {
      const updated = await equbRequest<CurrentPayout>(
        `${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/sell-for-income`,
        sellRound ? { ...data, roundNo: sellRound } : data,
      );
      setCurrentPayout(updated);
      setShowSellForIncome(false);
      setPickedBuyer(null);
      setDrawRefresh(n => n + 1);
      setSuccess(t("Round sold for equb income to position #{buyerPositionNumber}.", { buyerPositionNumber: data.buyerPositionNumber }));
    });
  };
  
  const isCreate = view === "configuration" && !cycleId;
  const isCycleList = view === "cycles" && !cycleId;
  const canConfigure = can("EQUB_CYCLE_CREATE");
  const finishedStatuses = ["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"];
  // A finished cycle is read-only: every mutating action is hidden (collections, draw, payout,
  // income, expense, setup). Reconcile & close stays available so the close-out can still finish.
  const isFinished = Boolean(cycle && finishedStatuses.includes(cycle.lifecycleStatus));
  const showNextEqubRequest = Boolean(
    cycle && currentWorkspaceCycle
    && cycle.equbCycleId === currentWorkspaceCycle.equbCycleId
    && finishedStatuses.includes(cycle.lifecycleStatus)
    && finishedStatuses.includes(currentWorkspaceCycle.lifecycleStatus)
    && (view === "overview" || view === "cycles" && Boolean(cycleId)),
  );
  const renderCycleDashboard = () => {
    if (!selected || !cycle || !cycleOverview) return null;
    return <CycleOverviewDashboard
      overview={cycleOverview}
      savingsHref={equbPath(tenantId, "savings", selected.equbWorkspaceId, cycle.equbCycleId)}
      payoutsHref={equbPath(tenantId, "payouts", selected.equbWorkspaceId, cycle.equbCycleId)}
      drawHref={equbPath(tenantId, "draw", selected.equbWorkspaceId, cycle.equbCycleId)}
      setupHref={equbPath(tenantId, "configuration", selected.equbWorkspaceId, cycle.equbCycleId)}
      membersHref={equbPath(tenantId, "participants", selected.equbWorkspaceId, cycle.equbCycleId)}
      bylawsHref={equbPath(tenantId, "rules", selected.equbWorkspaceId, cycle.equbCycleId)}
      reconcileHref={equbPath(tenantId, "reconcile", selected.equbWorkspaceId, cycle.equbCycleId)}
      canStartCollecting={cycle.lifecycleStatus === "READY" && can("EQUB_CYCLE_ACTIVATE") && cycleOverview.participants.positions > 0}
      startPending={pending}
      onStartCollecting={() => void activateCycle()}
    />;
  };
  return <div className="ui-workflow equb-workspace" aria-busy={pending}>
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(load)}>{t("Try again")}</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
    {!loaded && !error && <ContentSkeleton variant="dashboard" />}
    {loaded && !selected && !error && <EmptyState title={t("No EQUB has been established")}>{workspaces.canCreateWorkspace ? t("Establish an EQUB workspace to get started.") : t("An authorized operator must establish a workspace for this organization.")}</EmptyState>}
    {selected && loaded && <>
      {(workspaces.items.length > 1 || workspaces.nextCursor) &&<div className="ui-workspace-control"><Field id="equb-workspace" label={t("EQUB workspace")}><Select value={selected.equbWorkspaceId} disabled={pending} onChange={event => router.push(equbPath(tenantId, view, event.target.value))}>{!workspaces.items.some(w => w.equbWorkspaceId === selected.equbWorkspaceId) && <option value={selected.equbWorkspaceId}>{selected.name}</option>}{workspaces.items.map(w => <option key={w.equbWorkspaceId} value={w.equbWorkspaceId}>{w.name}</option>)}</Select></Field>{workspaces.nextCursor && <Button variant="ghost" disabled={pending} onClick={() => void run(async () => { const page = await equbRequest<Page<EqubWorkspace>>(`${base}?cursor=${encodeURIComponent(workspaces.nextCursor!)}`); setWorkspaces({ ...page, canCreateWorkspace: workspaces.canCreateWorkspace, items: [...workspaces.items, ...page.items] }); })}>{t("More workspaces")}</Button>}</div>}
      {showNextEqubRequest && <CycleRequestPanel key={`request-${selected.equbWorkspaceId}-${cycle!.equbCycleId}`} tenantId={tenantId} workspaceId={selected.equbWorkspaceId} canRequest={can("EQUB_CYCLE_CREATE")} />}
      {smsLimitReached && <SmsQuotaBanner href={`/workspace/${encodeURIComponent(tenantId)}/equb/subscription?equb=${encodeURIComponent(selected.equbWorkspaceId)}`} />}
      {view === "overview" && (!can("EQUB_CYCLE_READ")
        ? <Notice>{t("You don't have access to EQUB records. Contact your administrator.")}</Notice>
        : cycle && cycleOverview
          ? renderCycleDashboard()
          : cycle
            ? error ? null : <LoadingState label={t("Loading EQUB overview...")} />
            : error ? null : <EmptyState title={t("No EQUB cycle is available")} action={<a className="ui-button ui-button--secondary" href={href("configuration")}>{t("Set up an EQUB")}</a>}>{t("Create the first cycle to begin.")}</EmptyState>)}
      {view === "cycles" && (cycleId ? cycle ? <>
        {cycleOverview ? renderCycleDashboard() : error ? null : <LoadingState label={t("Loading cycle overview...")} />}
      </> : !error && <Notice>{t("You don't have access to this EQUB.")}</Notice> : (!can("EQUB_CYCLE_READ") ? <Notice>{t("You don't have access to EQUB records. Contact your administrator.")}</Notice> : cyclesFailed ? <Notice>{t("EQUB history couldn't be loaded. Use Try again above to refresh this view.")}</Notice> : <CycleList historyOnly offerActiveCycleLink={cycleStatus === "finished"} hideCycleId={hideCycleId} cycles={cycles.items} cycleHref={item => memberUserId ? equbPath(tenantId, "overview", selected.equbWorkspaceId, item.equbCycleId) : href("cycles", item.equbCycleId)} />))}

      {view === "participants" && (cycle && can("EQUB_PARTICIPATION_READ") ? <CycleParticipants key={cycle.equbCycleId} tenantId={tenantId} workspaceId={selected.equbWorkspaceId} cycle={cycle} actions={actions} refresh={load} /> : <EmptyState title={cycle ? t("Member access unavailable") : t("Choose an EQUB")} action={<a className="ui-button ui-button--secondary" href={href("cycles")}>{t("View history")}</a>}>{cycle ? t("Contact your administrator for access to this EQUB's members.") : t("Open an EQUB from the overview to view its members.")}</EmptyState>)}
        {view === "savings" && (cycle && can("EQUB_SAVING_READ") ? <CycleSavings key={cycle.equbCycleId} tenantId={tenantId} workspaceId={selected.equbWorkspaceId} cycle={cycle} workspaceName={selected.name} actions={isFinished ? actions.filter(a => a !== "EQUB_SAVING_RECORD") : actions} memberUserId={memberUserId} bankAccounts={selected.profile.bankAccounts ?? []} /> : !cycle && can("EQUB_CYCLE_READ") && !cyclesFailed ? <CycleList cycles={cycles.items} selectedTab={cycleStatus} tabHref={tab => equbPath(tenantId, "savings", selected.equbWorkspaceId, undefined, tab)} cycleHref={item => equbPath(tenantId, "savings", selected.equbWorkspaceId, item.equbCycleId)} /> : <EmptyState title={cycle ? t("Savings access unavailable") : t("Choose an EQUB")} action={<a className="ui-button ui-button--secondary" href={href("cycles")}>{t("View history")}</a>}>{cycle ? t("Ask your administrator for access to this EQUB's savings.") : t("Open an EQUB from the overview to track its savings.")}</EmptyState>)}
      {/* Drawing a winner and handing over the pot are separate jobs, so the draw
          stands alone and the payout keeps the status, history and sign-off. */}
      {view === "draw" && !cycle && selected && can("EQUB_CYCLE_READ") && !cyclesFailed && (
        <CycleList cycles={cycles.items} selectedTab={cycleStatus} tabHref={tab => equbPath(tenantId, "draw", selected.equbWorkspaceId, undefined, tab)} cycleHref={item => equbPath(tenantId, "draw", selected.equbWorkspaceId, item.equbCycleId)} />
      )}
      {view === "draw" && cycle && selected && (() => {
        return <div className="ui-stack">
          <PayoutDraw
            tenantId={tenantId}
            workspaceId={selected.equbWorkspaceId}
            cycleId={cycle.equbCycleId}
            canManage={!isFinished && can("EQUB_CYCLE_ACTIVATE")}
            drawMode={cycle.snapshot.rules.drawMode === "UPFRONT" ? "UPFRONT" : "PER_ROUND"}
            onConfirmWinner={handleSpinnerConfirm}
            onSellForIncome={(round) => { setSellRound(round); setPickedBuyer(null); setShowSellForIncome(true); }}
            onSellTurn={(round) => { setSellRound(round); setShowSellDialog(true); }}
            buyerSpin={buyerSpin}
            onBuyerPicked={(entry) => { setPickedBuyer(entry); setBuyerSpin(null); setShowSellForIncome(true); }}
            onBuyerSpinCancel={() => setBuyerSpin(null)}
            refreshKey={drawRefresh}
          />
          {showSellForIncome && sellRound !== null && (
            <SellForIncomeDialog
              tenantId={tenantId}
              workspaceId={selected.equbWorkspaceId}
              cycleId={cycle.equbCycleId}
              round={sellRound}
              price={cycle.snapshot.rules.roundSalePrice}
              currency={cycle.snapshot.rules.currency || "ETB"}
              pickedBuyer={pickedBuyer}
              pending={pending}
              onCancel={() => { setShowSellForIncome(false); setPickedBuyer(null); }}
              onSpin={(entries) => { setShowSellForIncome(false); setBuyerSpin({ round: sellRound, entries }); }}
              onSubmit={handleSellForIncome}
            />
          )}
          {showSellDialog && sellRound !== null && (
            <SellTurnDialog
              tenantId={tenantId}
              workspaceId={selected.equbWorkspaceId}
              cycleId={cycle.equbCycleId}
              round={sellRound}
              currency={cycle.snapshot.rules.currency || "ETB"}
              onCancel={() => setShowSellDialog(false)}
              pending={pending}
              onSubmit={async (data) => {
                const updated = await equbRequest<CurrentPayout>(`${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/sell-turn`, { ...data, round: sellRound });
                if (updated?.status) setCurrentPayout(updated);
                setShowSellDialog(false);
                setDrawRefresh(n => n + 1);
                setSuccess(t("The turn has been sold."));
              }}
            />
          )}
        </div>;
      })()}
      {view === "payouts" && cycle && (
        <div className="ui-stack">
        {/* One table of rounds; how it was decided, the money, and the sign-off all
            live in the row's detail rather than stacked on the page. */}
        <PayoutRecords
          key={cycle.equbCycleId}
          tenantId={tenantId}
          workspaceId={selected.equbWorkspaceId}
          cycle={cycle}
          canManage={!isFinished && can("EQUB_CYCLE_CONFIGURE")}
        />
        </div>
      )}
      {view === "configuration" && <EqubSettingsPage
        path={`${base}/${selected.equbWorkspaceId}`}
        workspace={selected}
        cycleStatus={cycle?.lifecycleStatus}
        cycleId={cycle?.equbCycleId}
        cycleOfficerRoles={cycle?.snapshot.rules.officerRoles}
        allowedFrequencies={cycle?.allowedFrequencies}
        planLimits={cycle?.planLimits}
        canEdit={!isFinished && canConfigure}
        onWorkspaceUpdated={setSelected}
        onActivated={() => void load()}
      />}
      {view === "expenses" && (cycle ? (
        <CycleExpenses
          key={cycle.equbCycleId}
          tenantId={tenantId}
          workspaceId={selected.equbWorkspaceId}
          cycle={cycle}
          actions={actions}
          canManage={!isFinished}
        />
      ) : (
        <EmptyState title={t("Choose an EQUB")} action={<a className="ui-button ui-button--secondary" href={href("cycles")}>{t("View history")}</a>}>
          {t("Select an EQUB from the overview to view its expenses.")}
        </EmptyState>
      ))}
      {view === "income" && (cycle ? (
        <CycleIncome
          key={cycle.equbCycleId}
          tenantId={tenantId}
          workspaceId={selected.equbWorkspaceId}
          cycle={cycle}
          canManage={!isFinished}
        />
      ) : (
        <EmptyState title={t("Choose an EQUB")} action={<a className="ui-button ui-button--secondary" href={href("cycles")}>{t("View history")}</a>}>
          {t("Select an EQUB from the overview to manage its income.")}
        </EmptyState>
      ))}
      {view === "reconcile" && (cycle ? (
        <ReconciliationAndClose
          key={cycle.equbCycleId}
          tenantId={tenantId}
          workspaceId={selected.equbWorkspaceId}
          cycleId={cycle.equbCycleId}
          canManage={can("EQUB_CYCLE_ACTIVATE")}
          cycleStatus={cycle.lifecycleStatus}
          onFinished={message => { setSuccess(message); void run(load); }}
        />
      ) : (
        <EmptyState title={t("Choose an EQUB")} action={<a className="ui-button ui-button--secondary" href={href("cycles")}>{t("View history")}</a>}>
          {t("Select an EQUB from the overview to reconcile and close it.")}
        </EmptyState>
      ))}
      {view === "rules" && cycle?.equbCycleId && (
        // EQUB bylaws are scoped to the cycle, so each cycle keeps its own version history
        // starting at 1 (a new cycle is seeded from the previous cycle's active bylaw).
        <BylawPage tenantId={tenantId} product="equb" workspaceId={cycle.equbCycleId} readOnly={!canConfigure} />
      )}
      {view === "audit-log" && (
        <AuditLogTable events={auditEvents} error={auditError} exportFileName={`equb-${selected?.name ?? "workspace"}-audit-log`} exportTitle={`${selected?.name ?? "EQUB"} · EQUB audit log`} />
      )}
    </>}
    {establishing && <Dialog title={t("Establish EQUB")} busy={pending} onClose={() => setEstablishing(false)}>{dialogError && <Notice tone="error">{dialogError}</Notice>}<form noValidate data-equb-establish onSubmit={establish}><fieldset disabled={pending}><WorkspaceSetupFields product="EQUB" idPrefix="workspace" errors={errors} disabled={pending} /><div className="ui-dialog-footer"><Button disabled={pending}>{pending ? t("Establishing...") : t("Establish EQUB")}</Button></div></fieldset></form></Dialog>}
  </div>;
}
