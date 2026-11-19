"use client";
import { useEffect, useRef, useState } from "react";
import type { EqubCycleReconciliation } from "../../../../../packages/contracts/src/equb/index";
import { Button, SectionCard, Notice, LoadingState, StatusBadge } from "../../components/ui";
import { money, formatDate } from "../../components/ui/format";
import { equbRequest } from "./request";
import { equbPath } from "./presentation";
import { CycleCloseout } from "./cycle-closeout";

/**
 * Reconcile and close: the final lifecycle step. It shows the actual money
 * collected against what was paid out, plus income and expenses, records a
 * reconciliation, and — once the cycle reconciles cleanly — closes it. A
 * successful (balanced) reconciliation is required before the cycle can close.
 */
export function ReconciliationAndClose({ tenantId, workspaceId, cycleId, canManage, cycleStatus, onFinished }: {
  tenantId: string; workspaceId: string; cycleId: string; canManage: boolean; cycleStatus: string; onFinished: (message: string) => void;
}) {
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycleId)}`;
  const [state, setState] = useState<EqubCycleReconciliation>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  async function load() {
    try { setState(await equbRequest<EqubCycleReconciliation>(`${base}/reconciliation`)); }
    catch (e) { setError(e instanceof Error ? e.message : "We couldn't load the reconciliation."); }
  }
  useEffect(() => { void load(); }, [base]);

  async function reconcile() {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try { setState(await equbRequest<EqubCycleReconciliation>(`${base}/reconcile`, {}, "POST")); }
    catch (e) { setError(e instanceof Error ? e.message : "We couldn't record the reconciliation."); await load(); }
    finally { lock.current = false; setPending(false); }
  }

  async function distribute() {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try { setState(await equbRequest<EqubCycleReconciliation>(`${base}/distribute`, {}, "POST")); }
    catch (e) { setError(e instanceof Error ? e.message : "We couldn't distribute the net income."); await load(); }
    finally { lock.current = false; setPending(false); }
  }

  if (error && !state) return <Notice tone="error">{error}</Notice>;
  if (!state) return <SectionCard title="Reconcile and close"><LoadingState label="Loading financial totals..." /></SectionCard>;

  const balanced = Number(state.discrepancyAmount) === 0;
  const activeCycle = cycleStatus === "ACTIVE";
  const savingsHref = equbPath(tenantId, "savings", workspaceId, cycleId);
  const hasNetIncome = Number(state.netIncome) > 0;
  const showDistribution = state.distributed || hasNetIncome;
  const canDistribute = canManage && activeCycle && state.canReconcile && hasNetIncome && !state.distributed;
  const colSpan = 6;
  const distributedTotal = state.totals.distributed;

  return <div className="ui-stack">
    {error && <Notice tone="error">{error}</Notice>}

    <SectionCard title="Member settlement" actions={showDistribution
      ? <span className="rc-net">Net income <strong>{money(state.distributable, state.currency)}</strong>{state.distributed ? <StatusBadge status="DISTRIBUTED" /> : canDistribute ? <Button variant="primary" disabled={pending} onClick={() => void distribute()}>{pending ? "Paying..." : "Pay all"}</Button> : null}</span>
      : undefined}>
      <div className="ui-table-scroll">
        <table className="ui-table rc-members">
          <thead>
            <tr>
              <th scope="col">Member</th>
              <th scope="col" className="rc-num">Saving</th>
              <th scope="col" className="rc-num">Payout received</th>
              <th scope="col" className="rc-num">Net (saving − received)</th>
              <th scope="col" className="rc-num">Net income share</th>
              <th scope="col" className="rc-action"><span className="visually-hidden">Action</span></th>
            </tr>
          </thead>
          <tbody>
            {state.members.length === 0
              ? <tr><td colSpan={colSpan} className="rc-empty">No members in this cycle.</td></tr>
              : state.members.map(member => {
                const owes = Number(member.outstandingAmount) > 0;
                const net = (Number(member.paidAmount) - Number(member.returnedAmount)).toFixed(2);
                return <tr key={member.cycleParticipationId}>
                  <td><span className="rc-name">{member.personName ?? "Unnamed member"}</span> <span className="rc-pos">#{member.participationNo}</span></td>
                  <td className="rc-num">{money(member.paidAmount, state.currency)}</td>
                  <td className="rc-num">{money(member.returnedAmount, state.currency)}</td>
                  <td className={`rc-num${Number(net) !== 0 ? " rc-owes" : ""}`}>{money(net, state.currency)}</td>
                  <td className="rc-num">{money(member.distributionShare, state.currency)}</td>
                  <td className="rc-action">
                    {owes && canManage && activeCycle
                      ? <a className="ui-button ui-button--secondary" href={savingsHref}>Record payment</a>
                      : owes ? <span className="rc-owes">{money(member.outstandingAmount, state.currency)} owed</span>
                      : <span className="rc-settled">Settled</span>}
                  </td>
                </tr>;
              })}
          </tbody>
        </table>
      </div>
      {hasNetIncome && !state.distributed && canManage && activeCycle && !state.canReconcile && <Notice>Settle all contributions and finish every draw and payout before paying out the net income.</Notice>}
    </SectionCard>

    <SectionCard title="Reconciliation" actions={state.latest ? <StatusBadge status={state.latest.status} /> : undefined}>
      <table className="ui-table rc-ledger">
        <tbody>
          <tr><td>Collected from members</td><td className="rc-num">+ {money(state.totals.collectedContributions, state.currency)}</td></tr>
          <tr><td>Paid out to winners</td><td className="rc-num">− {money(state.totals.payoutsFulfilled, state.currency)}</td></tr>
          <tr className="rc-ledger-sub"><td>Difference (collected − paid out)</td><td className={`rc-num${balanced ? " fc-ok" : " fc-warn"}`}>{money(state.discrepancyAmount, state.currency)}</td></tr>
          <tr><td>Income (round sales, etc.)</td><td className="rc-num">+ {money(state.totals.income, state.currency)}</td></tr>
          <tr><td>Expenses</td><td className="rc-num">− {money(state.totals.expenses, state.currency)}</td></tr>
          <tr className="rc-ledger-total"><td>Net income (income − expenses)</td><td className="rc-num">{money(state.netIncome, state.currency)}</td></tr>
          <tr><td>Revenue distributed to members</td><td className="rc-num">− {money(distributedTotal, state.currency)}</td></tr>
          <tr className="rc-ledger-total"><td>Remaining to distribute</td><td className={`rc-num${Number(state.distributable) === 0 ? " fc-ok" : " fc-warn"}`}>{money(state.distributable, state.currency)}</td></tr>
          {state.latest && <tr><td>Last checked</td><td className="rc-num">{formatDate(state.latest.reconciledAt)}</td></tr>}
        </tbody>
      </table>

      {balanced
        ? state.reconciled
          ? <Notice tone="success">Collected and paid-out totals match. This cycle is reconciled.</Notice>
          : <Notice>Collected and paid-out totals match. Reconcile the cycle to continue to close.</Notice>
        : <Notice tone="error">The collected total does not match the amount paid out by {money(state.discrepancyAmount, state.currency)}. Resolve the difference, then reconcile again.</Notice>}

      {!state.canReconcile && <Notice>Finish every draw and payout and settle all contributions before reconciling.</Notice>}

      {canManage && state.canReconcile && activeCycle && <div className="ui-actions" style={{ marginTop: "1rem" }}>
        <Button variant="primary" disabled={pending} onClick={() => void reconcile()}>{pending ? "Reconciling..." : state.latest ? "Reconcile again" : "Reconcile"}</Button>
      </div>}
    </SectionCard>

    {activeCycle && canManage && (
      <CycleCloseout key={`closeout-${cycleId}`} tenantId={tenantId} workspaceId={workspaceId} cycleId={cycleId} onFinished={onFinished} />
    )}

    <style jsx>{`
      .fc-ok { color: var(--ui-success, #16845b); font-weight: 600; }
      .fc-warn { color: var(--ui-danger, #b42318); font-weight: 600; }
      .rc-num { text-align: right; font-variant-numeric: tabular-nums; }
      .rc-action { text-align: right; width: 1%; white-space: nowrap; }
      .rc-owes { color: var(--ui-danger, #b42318); font-weight: 600; }
      .rc-pos { color: var(--ui-muted); font-weight: 400; }
      .rc-settled { color: var(--ui-muted); font-size: var(--ui-text-sm, 0.85rem); }
      .rc-empty { text-align: center; color: var(--ui-muted); }
      .rc-net { display: inline-flex; align-items: center; gap: 0.6rem; font-size: var(--ui-text-sm, 0.85rem); color: var(--ui-muted); }
      .rc-net strong { color: var(--ui-text); font-size: 1rem; }
      .rc-ledger { min-width: 0; margin-bottom: 1rem; }
      .rc-ledger td { white-space: nowrap; }
      .rc-ledger-sub td { color: var(--ui-muted); }
      .rc-ledger-total td { font-weight: 700; }
    `}</style>
  </div>;
}
