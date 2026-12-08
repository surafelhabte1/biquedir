"use client"; import { useT } from "../../i18n/client";

import { useEffect, useRef, useState } from "react";
import type { EqubCycleCloseout, EqubCycleReconciliation } from "../../../../../packages/contracts/src/equb/index";
import { Button, Notice, LoadingState, SectionCard, StatusBadge, ConfirmationDialog } from "../../components/ui";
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
}) { const t = useT();
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycleId)}`;
  const [state, setState] = useState<EqubCycleReconciliation>();
  const [progress, setProgress] = useState<EqubCycleCloseout>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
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
      setError(cause instanceof Error ? cause.message : t("We couldn't load the cycle totals."));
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
      setError(cause instanceof Error ? cause.message : t("We couldn't complete this step."));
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
      setError(cause instanceof Error ? cause.message : t("We couldn't finish this EQUB."));
      await load();
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  if (error && (!state || !progress)) return <Notice tone="error">{error} <Button variant="ghost" onClick={() => void load()}>{t("Try again")}</Button></Notice>;
  if (!state || !progress) return <SectionCard title={t("Finish this EQUB")}><LoadingState label={t("Loading cycle totals...")} /></SectionCard>;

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
  const canPayMembers = canManage && activeCycle && state.comparisonChecked && netIncome > 0 && !state.distributed;
  const canFinish = canManage && activeCycle && progress.canFinish;
  const workDescription = workStep === "draw" ? t(progress.steps.draw.remaining === 1 ? "{count} round needs a winner." : "{count} rounds need a winner.", { count: progress.steps.draw.remaining })
    : workStep === "payout" ? t(progress.steps.payout.remaining === 1 ? "{count} winner payment left." : "{count} winner payments left.", { count: progress.steps.payout.remaining })
    : workStep === "contributions" ? t("{amount} still to collect.", { amount: money(progress.steps.contributions.outstandingAmount, state.currency) })
    : workStep === "returns" ? t("{amount} still to return.", { amount: money(progress.steps.returns.amount, state.currency) })
    : t("All round payments and savings returns are done.");
  const moneyCheckDescription = !state.canReconcile ? t("Finish round work first.")
    : state.reconciled ? t("Collected savings match the payments.")
    : state.comparisonChecked ? t("The difference is recorded. You may close this EQUB after confirming.")
    : difference === 0 ? t("Amounts match. Save the check.")
    : difference > 0 ? t("{amount} is not matched. Review payouts.", { amount: money(difference, state.currency) })
    : t("Payments are {amount} more than collections. Review payouts.", { amount: money(Math.abs(difference), state.currency) });
  const netIncomeDescription = state.distributed ? t("Payout recorded.")
    : netIncome > 0 ? t("{amount} left to share.", { amount: money(state.distributable, state.currency) })
    : t("No money left to share.");
  const finishDescription = state.comparisonChecked && !state.reconciled
    ? t("A difference is recorded. You may close after confirming.")
    : state.distributed ? netIncomeDescription
    : netIncome > 0 ? netIncomeDescription
    : canFinish ? t("Everything is ready.")
    : t("Complete the money check first.");

  return <div className="ui-stack">
    {error && <Notice tone="error">{error}</Notice>}

    <SectionCard title={t("Finish this EQUB")}>
      <div className="finish-step">
        <div className="finish-step__row">
          <span className="finish-step__number">1</span>
          <div className="finish-step__copy"><strong>{t("Finish round work")}</strong><span>{workDescription}</span></div>
          <StatusBadge status={workStep ? "IN_REVIEW" : "PAID"} label={workStep ? t("Needs action") : t("Done")} />
          {workStep && workHref && <a className="ui-button ui-button--secondary" href={workHref}>{t(WORK_STEP[workStep].action)}</a>}
        </div>
      </div>

      <div className="finish-step">
        <div className="finish-step__row">
          <span className="finish-step__number">2</span>
          <div className="finish-step__copy"><strong>{t("Check the money")}</strong><span>{moneyCheckDescription}</span></div>
          <StatusBadge status={!state.canReconcile ? "PENDING" : state.reconciled ? "PAID" : state.comparisonChecked ? "IN_REVIEW" : difference === 0 ? "READY_TO_PAY" : "UNPAID"}
            label={!state.canReconcile ? t("Waiting") : state.reconciled ? t("Done") : state.comparisonChecked ? t("Difference recorded") : difference === 0 ? t("Ready") : t("Review")} />
          {state.canReconcile && !state.reconciled && !state.comparisonChecked && difference !== 0 && <a className="ui-button ui-button--secondary" href={equbPath(tenantId, "payouts", workspaceId, cycleId)}>{t("Review payouts")}</a>}
          {canManage && activeCycle && state.canReconcile && !state.comparisonChecked && <Button variant="primary" disabled={pending} onClick={() => void run(() => equbRequest(`${base}/reconcile`, {}, "POST"))}>
            {pending ? t("Checking...") : difference === 0 ? t("Check totals") : t("Record difference")}
          </Button>}
        </div>

        <div className="finish-money-grid">
          <MoneyItem label={t("Collected from members")} value={state.totals.collectedContributions} currency={state.currency} />
          <MoneyItem
            label={t("Paid out")}
            value={String(Number(state.totals.payoutsFulfilled) + Number(state.totals.returnedToLeavingMembers))}
            currency={state.currency}
            detail={t("Winners {paid} · Savings returned {returned}", { paid: money(state.totals.payoutsFulfilled, state.currency), returned: money(state.totals.returnedToLeavingMembers, state.currency) })}
          />
          <MoneyItem label={t("Difference")} value={String(Math.abs(difference))} currency={state.currency} emphasis />
        </div>

        {state.latest && <span className="finish-step__date">Last checked {formatDate(state.latest.reconciledAt, t.locale)}</span>}
      </div>

      <div className="finish-step finish-step--last">
        <div className="finish-step__row">
          <span className="finish-step__number">3</span>
          <div className="finish-step__copy"><strong>{t("Finish EQUB")}</strong><span>{finishDescription}</span></div>
          <StatusBadge status={progress.canFinish ? "PAID" : "PENDING"} label={progress.canFinish ? t("Ready") : t("Waiting")} />
          {canPayMembers && <Button variant="primary" disabled={pending} onClick={() => void run(() => equbRequest(`${base}/distribute`, {}, "POST"))}>
            {pending ? t("Saving...") : t("Record payout")}
          </Button>}
          {canFinish && <Button variant="primary" disabled={pending} onClick={() => setConfirmClose(true)}>{t("Finish EQUB")}</Button>}
        </div>

        <div className="finish-money-grid finish-money-grid--result">
          <MoneyItem label={t("Total income")} value={state.totals.income} currency={state.currency} />
          <MoneyItem label={t("Expenses")} value={state.totals.expenses} currency={state.currency} />
          <MoneyItem label={t("Left to share")} value={String(Math.max(netIncome, 0))} currency={state.currency} emphasis />
        </div>

        {state.distributed && <span className="finish-step__date">{t("Payout recorded.")}</span>}
      </div>

      {confirmClose && <ConfirmationDialog
        title={state.reconciled ? t("Finish this EQUB?") : t("Close with a difference?")}
        description={state.reconciled
          ? t("All round payouts and member obligations are settled. Finish this EQUB and move it to history?")
          : t("The money check shows a difference of {amount}. All round payouts are finished. Close this EQUB with the difference recorded?", { amount: money(Math.abs(difference), state.currency) })}
        confirmLabel={t("Finish EQUB")}
        cancelLabel={t("Cancel")}
        busy={pending}
        onCancel={() => setConfirmClose(false)}
        onConfirm={() => { setConfirmClose(false); void finish(); }}
      />}

      {state.members.length > 0 && <details className="finish-member-details">
        <summary>{t("Member details")}</summary>
        <div className="ui-table-scroll">
          <table className="ui-table">
            <thead><tr><th>{t("Member")}</th><th>{t("Saved")}</th><th>{t("Received")}</th><th>{t("Net income share")}</th></tr></thead>
            <tbody>{state.members.map(member => <tr key={member.cycleParticipationId}>
              <td>{member.personName ?? t("Member")} #{member.participationNo}</td>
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
