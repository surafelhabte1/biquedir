"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { EqubWorkspace, EqubCycle, EqubCycleOverview, CurrentPayout, EligiblePosition } from "../../../../../packages/contracts/src/equb/index";
import { Button, PageHeader, SectionCard, Field, Select, Notice, EmptyState, LoadingState, WorkspaceSetupFields, SummaryMetric, BackLink } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { workspaceFormErrors, workspaceFormPayload, workspaceFormValues } from "../../lib/workspace-form";
import { formatDate, money } from "../../components/ui/format";
import { CycleParticipants } from "./cycle-participants";
import { CycleSavings } from "./cycle-savings";
import { PayoutRecords } from "./payout-records";
import { CycleExpenses } from "./cycle-expenses";
import { CycleIncome } from "./cycle-income";
import { CycleList } from "./cycle-list";
import { CycleCloseout } from "./cycle-closeout";
import { CycleRequestPanel } from "./cycle-request-panel";
import { EqubSettingsPage } from "./equb-settings";
import { EqubDemoDashboard } from "./demo-dashboard";
import { PayoutDraw } from "./payout-draw";
import { SellForIncomeDialog } from "./sell-for-income-dialog";
import { SellTurnDialog } from "./sell-turn-dialog";
import { equbPath, ruleValue, cycleListGroup, type EqubView } from "./presentation";
import { equbRequest } from "./request";
import { AuditLogTable, type AuditLogEntry } from "../audit/audit-log-table";
import { BylawPage } from "../bylaws/bylaw-page";

type Page<T> = { items: T[]; nextCursor?: string; canCreateWorkspace?: boolean };
type EqubDashboardData = {
  monthlyFinancialTotals: { month: string; income: string; expenses: string }[];
  yearIncomeTotal: string;
  yearExpenseTotal: string;
};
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
export function EqubWorkspaceView({ tenantId, workspaceId, cycleId, cycleStatus = "active", view = "overview", memberUserId }: { tenantId: string; workspaceId?: string; cycleId?: string; cycleStatus?: "active" | "finished"; view?: EqubView; memberUserId?: string }) {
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
  const [dashboard, setDashboard] = useState<EqubDashboardData>();
  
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
    setLoaded(false); setSelected(undefined); setCycle(undefined); setCycleOverview(undefined); setDashboard(undefined); setCyclesFailed(false); setEditingConfig(false);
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
    if (view === "overview") {
      const summary = await equbRequest<EqubDashboardData>(`${path}/dashboard`);
      if (current !== generation.current) return;
      setDashboard(summary);
      setLoaded(true);
      return;
    }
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
    let active = true;
    setPending(true); setError("");
    void load().catch(e => { if (active) setError(e instanceof Error ? e.message : "EQUB service unavailable."); })
      .finally(() => { if (active) setPending(false); });
    return () => { active = false; generation.current++; };
  }, [tenantId, workspaceId, cycleId, view]);
  async function activateCycle() {
    if (!selected || !cycle) return;
    await run(async () => {
      await equbRequest(`${base}/${encodeURIComponent(selected.equbWorkspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}/activate`, {});
      setSuccess("Cycle activated. Collections can begin.");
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
    } catch (e) { setDialogError(e instanceof Error ? e.message : "We couldn't establish this EQUB."); }
    finally { lock.current = false; setPending(false); }
  }
  

  const fetchPayoutData = useCallback(async () => {
    if (!cycle || !selected) return;
    try {
      const current = await equbRequest<CurrentPayout>(`${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/current`);
      setCurrentPayout(current);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load payout data");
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

  if (view === "overview") return <div className="ui-workflow equb-workspace" aria-busy={pending}>
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(load)}>Try again</Button></Notice>}
    {!loaded && !error && <LoadingState label="Loading EQUB overview..." />}
    {loaded && !selected && !error && <EmptyState title="No EQUB workspace">Establish an EQUB workspace to view its financial summary.</EmptyState>}
    {dashboard && <EqubDemoDashboard dashboard={dashboard} />}
  </div>;
  
  // Payout handlers
  const handleSpinnerConfirm = async (position: EligiblePosition, round: number) => {
    if (!selected || !cycle) return;
    try {
      const updated = await equbRequest<any>(
        `${base}/${selected.equbWorkspaceId}/cycles/${cycle.equbCycleId}/payouts/select-winner`,
        { positionNumber: position.positionNumber, memberId: position.memberId, round }
      );
      setCurrentPayout(updated);
      setSuccess(`Winner selected: Position #${position.positionNumber} - ${position.memberName}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to select winner");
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
      setSuccess(`Round sold for equb income to position #${data.buyerPositionNumber}.`);
    });
  };
  
  const isCreate = view === "configuration" && !cycleId;
  const isCycleList = view === "cycles" && !cycleId;
  const canConfigure = can("EQUB_CYCLE_CREATE");
  // Back returns to the previous page; the href is only a fallback when there is no
  // in-app history to pop (deep link / fresh load).
  const backFallback = cycleId
    ? equbPath(tenantId, "cycles", selected?.equbWorkspaceId, cycleId)
    : "/workspaces/equb";
  const goBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) router.back();
    else router.push(backFallback);
  };
  return <div className="ui-workflow equb-workspace" aria-busy={pending}>
    <BackLink href={backFallback} label="Back" onClick={goBack} />
    {isCycleList && (() => {
      const finishedCount = cycles.items.filter(c => cycleListGroup(c.lifecycleStatus) === "finished").length;
      return <PageHeader
        eyebrow={undefined}
        title="History"
        badge={<span className="ui-count">{finishedCount}</span>}
      />;
    })()}
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(load)}>Try again</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
    {!loaded && !error && <LoadingState label="Loading EQUB workspace..." />}
    {loaded && !selected && !error && <EmptyState title="No EQUB has been established">{workspaces.canCreateWorkspace ? "Establish an EQUB workspace to get started." : "An authorized operator must establish a workspace for this organization."}</EmptyState>}
    {selected && loaded && <>
      {(workspaces.items.length > 1 || workspaces.nextCursor) &&<div className="ui-workspace-control"><Field id="equb-workspace" label="EQUB workspace"><Select value={selected.equbWorkspaceId} disabled={pending} onChange={event => router.push(equbPath(tenantId, view, event.target.value))}>{!workspaces.items.some(w => w.equbWorkspaceId === selected.equbWorkspaceId) && <option value={selected.equbWorkspaceId}>{selected.name}</option>}{workspaces.items.map(w => <option key={w.equbWorkspaceId} value={w.equbWorkspaceId}>{w.name}</option>)}</Select></Field>{workspaces.nextCursor && <Button variant="ghost" disabled={pending} onClick={() => void run(async () => { const page = await equbRequest<Page<EqubWorkspace>>(`${base}?cursor=${encodeURIComponent(workspaces.nextCursor!)}`); setWorkspaces({ ...page, canCreateWorkspace: workspaces.canCreateWorkspace, items: [...workspaces.items, ...page.items] }); })}>More workspaces</Button>}</div>}
      {view === "cycles" && (cycleId ? cycle ? <>
        {cycle.lifecycleStatus === "ACTIVE" && can("EQUB_CYCLE_ACTIVATE") && (
          <CycleCloseout key={`closeout-${cycle.equbCycleId}`} tenantId={tenantId} workspaceId={selected.equbWorkspaceId} cycleId={cycle.equbCycleId} onFinished={message => { setSuccess(message); void run(load); }} />
        )}
        {["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"].includes(cycle.lifecycleStatus) && (
          <CycleRequestPanel key={`request-${selected.equbWorkspaceId}`} tenantId={tenantId} workspaceId={selected.equbWorkspaceId} canRequest={can("EQUB_CYCLE_CREATE")} />
        )}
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
        <SectionCard title="EQUB details" actions={cycle.lifecycleStatus === "READY" && can("EQUB_CYCLE_ACTIVATE") ? ((cycleOverview?.participants.positions ?? 0) > 0 ? <Button variant="primary" disabled={pending} onClick={() => void activateCycle()}>{pending ? "Starting..." : "Start collecting"}</Button> : <a className="ui-button ui-button--secondary" href={href("participants")}>Add members</a>) : undefined}>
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
          {cycleOverview.recentActivities.length ? <ul className="ui-activity-list">{cycleOverview.recentActivities.map((event, index) => <li key={`${event.action}-${event.occurredAt}-${index}`}><span>{activityLabel(event.action, event.resourceType)}</span><time dateTime={event.occurredAt}>{activityDate(event.occurredAt)}</time></li>)}</ul> : <EmptyState title="No recent activity">Recorded EQUB activity will appear here.</EmptyState>}
        </SectionCard>}
      </> : !error && <Notice>You don't have access to this EQUB.</Notice> : (!can("EQUB_CYCLE_READ") ? <Notice>You don't have access to EQUB records. Contact your administrator.</Notice> : cyclesFailed ? <Notice>EQUB history couldn't be loaded. Use Try again above to refresh this view.</Notice> : <CycleList historyOnly cycles={cycles.items} cycleHref={item => href("cycles", item.equbCycleId)} />))}

      {view === "participants" && (cycle && can("EQUB_PARTICIPATION_READ") ? <CycleParticipants key={cycle.equbCycleId} tenantId={tenantId} workspaceId={selected.equbWorkspaceId} cycle={cycle} actions={actions} refresh={load} /> : <EmptyState title={cycle ? "Member access unavailable" : "Choose an EQUB"} action={<a className="ui-button ui-button--secondary" href={href("cycles")}>View history</a>}>{cycle ? "Contact your administrator for access to this EQUB's members." : "Open an EQUB from the overview to view its members."}</EmptyState>)}
      {view === "savings" && (cycle && can("EQUB_SAVING_READ") ? <CycleSavings key={cycle.equbCycleId} tenantId={tenantId} workspaceId={selected.equbWorkspaceId} cycle={cycle} actions={actions} memberUserId={memberUserId} /> : !cycle && can("EQUB_CYCLE_READ") && !cyclesFailed ? <CycleList cycles={cycles.items} selectedTab={cycleStatus} tabHref={tab => equbPath(tenantId, "savings", selected.equbWorkspaceId, undefined, tab)} cycleHref={item => equbPath(tenantId, "savings", selected.equbWorkspaceId, item.equbCycleId)} /> : <EmptyState title={cycle ? "Savings access unavailable" : "Choose an EQUB"} action={<a className="ui-button ui-button--secondary" href={href("cycles")}>View history</a>}>{cycle ? "Ask your administrator for access to this EQUB's savings." : "Open an EQUB from the overview to track its savings."}</EmptyState>)}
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
            canManage={can("EQUB_CYCLE_ACTIVATE")}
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
                setSuccess("The turn has been sold.");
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
        />
        </div>
      )}
      {view === "configuration" && <EqubSettingsPage
        path={`${base}/${selected.equbWorkspaceId}`}
        workspace={selected}
        canEdit={canConfigure}
        onWorkspaceUpdated={setSelected}
      />}
      {view === "expenses" && (cycle ? (
        <CycleExpenses
          key={cycle.equbCycleId}
          tenantId={tenantId}
          workspaceId={selected.equbWorkspaceId}
          cycle={cycle}
          actions={actions}
        />
      ) : (
        <EmptyState title="Choose an EQUB" action={<a className="ui-button ui-button--secondary" href={href("cycles")}>View history</a>}>
          Select an EQUB from the overview to view its expenses.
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
        <EmptyState title="Choose an EQUB" action={<a className="ui-button ui-button--secondary" href={href("cycles")}>View history</a>}>
          Select an EQUB from the overview to manage its income.
        </EmptyState>
      ))}
      {view === "rules" && selected?.equbWorkspaceId && (
        <BylawPage tenantId={tenantId} product="equb" workspaceId={selected.equbWorkspaceId} readOnly={!canConfigure} />
      )}
      {view === "audit-log" && (
        <AuditLogTable events={auditEvents} error={auditError} />
      )}
    </>}
    {establishing && <Dialog title="Establish EQUB" busy={pending} onClose={() => setEstablishing(false)}>{dialogError && <Notice tone="error">{dialogError}</Notice>}<form noValidate data-equb-establish onSubmit={establish}><fieldset disabled={pending}><WorkspaceSetupFields product="EQUB" idPrefix="workspace" errors={errors} disabled={pending} /><div className="ui-dialog-footer"><Button disabled={pending}>{pending ? "Establishing..." : "Establish EQUB"}</Button></div></fieldset></form></Dialog>}
  </div>;
}
