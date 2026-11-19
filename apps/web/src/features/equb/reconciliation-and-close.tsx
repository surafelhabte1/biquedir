"use client";

import { useEffect, useRef, useState } from "react";
import type { EqubCycleCloseout, EqubCycleReconciliation } from "../../../../../packages/contracts/src/equb/index";
import { Button, Notice, LoadingState, SectionCard, StatusBadge } from "../../components/ui";
import { money, formatDate } from "../../components/ui/format";
import { equbRequest } from "./request";
import { equbPath } from "./presentation";

type WorkStep = "draw" | "payout" | "contributions" | "returns";

const WORK_STEP: Record<WorkStep, { action: string }> = {
  draw: { action: "Open draw" },
  payout: { action: "Open payouts" },
  contributions: { action: "Open collections" },
  returns: { action: "Open payouts" },
};

export function ReconciliationAndClose({ tenantId, workspaceId, cycleId, canManage, cycleStatus, onFinished }: {
  tenantId: string; workspaceId: string; cycleId: string; canManage: boolean; cycleStatus: string; onFinished: (message: string) => void;
}) {
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycleId)}`;
  const [state, setState] = useState<EqubCycleReconciliation>();
  const [progress, setProgress] = useState<EqubCycleCloseout>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  async function load() {
    setError("");
    try {
      const [reconciliation, closeout] = await Promise.all([
        equbRequest<EqubCycleReconciliation>(`${base}/reconciliation`),
        equbRequest<EqubCycleCloseout>(`${base}/closeout`),
      ]);
      setState(reconciliation);
      setProgress(closeout);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't load the cycle totals.");
    }
  }
  useEffect(() => { void load(); }, [base]);

  async function run(action: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      await action();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't complete this step.");
      await load();
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  async function finish() {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      await equbRequest(`${base}/finish`, {}, "POST");
      onFinished("EQUB finished. It is now part of your history.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "We couldn't finish this EQUB.");
      await load();
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  if (error && (!state || !progress)) return <Notice tone="error">{error} <Button variant="ghost" onClick={() => void load()}>Try again</Button></Notice>;
  if (!state || !progress) return <SectionCard title="Finish this EQUB"><LoadingState label="Loading cycle totals..." /></SectionCard>;

  const activeCycle = cycleStatus === "ACTIVE";
  const difference = Number(state.discrepancyAmount);
  const netIncome = Number(state.netIncome);
  const workStep = progress.nextStep && ["draw", "payout", "contributions", "returns"].includes(progress.nextStep)
    ? progress.nextStep as WorkStep
    : undefined;
  const workHref = workStep === "draw" ? equbPath(tenantId, "draw", workspaceId, cycleId)
    : workStep === "payout" || workStep === "returns" ? equbPath(tenantId, "payouts", workspaceId, cycleId)
    : workStep === "contributions" ? equbPath(tenantId, "savings", workspaceId, cycleId)
    : undefined;
  const canPayMembers = canManage && activeCycle && state.reconciled && netIncome > 0 && !state.distributed;
  const canFinish = canManage && activeCycle && progress.canFinish;
  const workDescription = workStep === "draw" ? `${progress.steps.draw.remaining} round${progress.steps.draw.remaining === 1 ? "" : "s"} need a winner.`
    : workStep === "payout" ? `${progress.steps.payout.remaining} winner payment${progress.steps.payout.remaining === 1 ? "" : "s"} left.`
    : workStep === "contributions" ? `${money(progress.steps.contributions.outstandingAmount, state.currency)} still to collect.`
    : workStep === "returns" ? `${money(progress.steps.returns.amount, state.currency)} still to return.`
    : "All round payments and savings returns are done.";
  const moneyCheckDescription = !state.canReconcile ? "Finish round work first."
    : state.reconciled ? "Collected savings match the payments."
    : difference === 0 ? "Amounts match. Save the check."
    : difference > 0 ? `${money(difference, state.currency)} is not matched. Review payouts.`
    : `Payments are ${money(Math.abs(difference), state.currency)} more than collections. Review payouts.`;
  const netIncomeDescription = state.distributed ? "Payout recorded."
    : netIncome > 0 ? `${money(state.distributable, state.currency)} left to share.`
    : "No money left to share.";

  return <div className="ui-stack">
    {error && <Notice tone="error">{error}</Notice>}

    <SectionCard title="Finish this EQUB">
      <div className="finish-step">
        <div className="finish-step__row">
          <span className="finish-step__number">1</span>
          <div className="finish-step__copy"><strong>Finish round work</strong><span>{workDescription}</span></div>
          <StatusBadge status={workStep ? "IN_REVIEW" : "PAID"} label={workStep ? "Needs action" : "Done"} />
          {workStep && workHref && <a className="ui-button ui-button--secondary" href={workHref}>{WORK_STEP[workStep].action}</a>}
        </div>
      </div>

      <div className="finish-step">
        <div className="finish-step__row">
          <span className="finish-step__number">2</span>
          <div className="finish-step__copy"><strong>Check the money</strong><span>{moneyCheckDescription}</span></div>
          <StatusBadge status={!state.canReconcile ? "PENDING" : state.reconciled ? "PAID" : difference === 0 ? "READY_TO_PAY" : "UNPAID"}
            label={!state.canReconcile ? "Waiting" : state.reconciled ? "Done" : difference === 0 ? "Ready" : "Review"} />
          {state.canReconcile && !state.reconciled && difference !== 0 && <a className="ui-button ui-button--secondary" href={equbPath(tenantId, "payouts", workspaceId, cycleId)}>Review payouts</a>}
          {canManage && activeCycle && state.canReconcile && !state.reconciled && difference === 0 && <Button variant="primary" disabled={pending} onClick={() => void run(() => equbRequest(`${base}/reconcile`, {}, "POST"))}>
            {pending ? "Checking..." : "Check totals"}
          </Button>}
        </div>

        <div className="finish-money-grid">
          <MoneyItem label="Collected from members" value={state.totals.collectedContributions} currency={state.currency} />
          <MoneyItem
            label="Paid out"
            value={String(Number(state.totals.payoutsFulfilled) + Number(state.totals.returnedToLeavingMembers))}
            currency={state.currency}
            detail={`Winners ${money(state.totals.payoutsFulfilled, state.currency)} · Savings returned ${money(state.totals.returnedToLeavingMembers, state.currency)}`}
          />
          <MoneyItem label="Difference" value={String(Math.abs(difference))} currency={state.currency} emphasis />
        </div>

        {state.latest && <span className="finish-step__date">Last checked {formatDate(state.latest.reconciledAt)}</span>}
      </div>

      <div className="finish-step finish-step--last">
        <div className="finish-step__row">
          <span className="finish-step__number">3</span>
          <div className="finish-step__copy"><strong>Finish EQUB</strong><span>{state.distributed ? netIncomeDescription : netIncome > 0 ? netIncomeDescription : canFinish ? "Everything is ready." : "Finish the money check first."}</span></div>
          <StatusBadge status={progress.canFinish ? "PAID" : "PENDING"} label={progress.canFinish ? "Ready" : "Waiting"} />
          {canPayMembers && <Button variant="primary" disabled={pending} onClick={() => void run(() => equbRequest(`${base}/distribute`, {}, "POST"))}>
            {pending ? "Saving..." : "Record payout"}
          </Button>}
          {canFinish && <Button variant="primary" disabled={pending} onClick={() => void finish()}>{pending ? "Finishing..." : "Finish EQUB"}</Button>}
        </div>

        <div className="finish-money-grid finish-money-grid--result">
          <MoneyItem label="Total income" value={state.totals.income} currency={state.currency} />
          <MoneyItem label="Expenses" value={state.totals.expenses} currency={state.currency} />
          <MoneyItem label="Left to share" value={String(Math.max(netIncome, 0))} currency={state.currency} emphasis />
        </div>

        {state.distributed && <span className="finish-step__date">Payout recorded.</span>}
      </div>

      {state.members.length > 0 && <details className="finish-member-details">
        <summary>Member details</summary>
        <div className="ui-table-scroll">
          <table className="ui-table">
            <thead><tr><th>Member</th><th>Saved</th><th>Received</th><th>Net income share</th></tr></thead>
            <tbody>{state.members.map(member => <tr key={member.cycleParticipationId}>
              <td>{member.personName ?? "Member"} #{member.participationNo}</td>
              <td>{money(member.paidAmount, state.currency)}</td>
              <td>{money(member.returnedAmount, state.currency)}</td>
              <td>{money(member.distributionShare, state.currency)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>}

      <style jsx>{`
        .finish-step { padding: 1rem 0; border-bottom: 1px solid var(--ui-border, #e5e7eb); }
        .finish-step--last { border-bottom: 0; padding-bottom: 0; }
        .finish-step__row { display: flex; align-items: center; gap: 0.75rem; }
        .finish-step__copy { display: flex; flex: 1; flex-direction: column; gap: 0.2rem; min-width: 0; }
        .finish-step__copy > span { color: var(--ui-muted); font-size: 0.875rem; }
        .finish-step__number { display: inline-flex; width: 1.75rem; height: 1.75rem; align-items: center; justify-content: center; border-radius: 50%; background: var(--ui-selected, #e0f2fe); color: var(--ui-primary, #087ea4); font-weight: 700; flex-shrink: 0; }
        .finish-money-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; margin: 0.9rem 0 0 2.5rem; }
        .finish-money-grid--result { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .finish-step__date { display: block; margin: 0.65rem 0 0 2.5rem; color: var(--ui-muted); font-size: 0.8rem; }
        .finish-member-details { margin-top: 1rem; }
        .finish-member-details summary { cursor: pointer; color: var(--ui-primary, #087ea4); font-weight: 600; }
        @media (max-width: 850px) { .finish-step__row { flex-wrap: wrap; } .finish-step__copy { flex-basis: calc(100% - 2.5rem); } .finish-step__row > :global(.ui-badge), .finish-step__row > :global(.ui-button) { margin-left: 2.5rem; } }
        @media (max-width: 700px) { .finish-money-grid, .finish-money-grid--result { grid-template-columns: repeat(2, minmax(0, 1fr)); margin-left: 0; } }
      `}</style>
    </SectionCard>
  </div>;
}

function MoneyItem({ label, value, currency, emphasis = false, detail }: { label: string; value: string; currency: string; emphasis?: boolean; detail?: string }) {
  return <div className={`finish-money${emphasis ? " finish-money--emphasis" : ""}`}>
    <span>{label}</span>
    <strong>{money(value, currency)}</strong>
    {detail && <small>{detail}</small>}
    <style jsx>{`
      .finish-money { display: flex; min-width: 0; flex-direction: column; gap: 0.25rem; padding: 0.75rem; border-radius: 0.5rem; background: var(--ui-surface-muted, #f8fafc); }
      .finish-money > span { color: var(--ui-muted); font-size: 0.8rem; }
      .finish-money > strong { font-size: 1rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
      .finish-money > small { color: var(--ui-muted); font-size: 0.7rem; line-height: 1.35; }
      .finish-money--emphasis > strong { color: var(--ui-primary, #087ea4); }
    `}</style>
  </div>;
}
