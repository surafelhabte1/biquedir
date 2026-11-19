"use client";
import { useEffect, useRef, useState } from "react";
import type { EqubCycleCloseout } from "../../../../../packages/contracts/src/equb/index";
import { Button, SectionCard, Notice, LoadingState } from "../../components/ui";
import { money } from "../../components/ui/format";
import { equbPath } from "./presentation";
import { equbRequest } from "./request";

const STEP_LABEL: Record<"draw" | "payout" | "contributions" | "reconcile" | "distribute", string> = {
  draw: "Draw every round",
  payout: "Pay out every winner",
  contributions: "Settle every contribution",
  reconcile: "Reconcile the cycle",
  distribute: "Distribute the net income",
};

/**
 * The guided close-out for an active cycle. One step is open at a time: the officer
 * clears it, comes back, and the next appears. The Finish button shows only once
 * every step is done.
 */
export function CycleCloseout({ tenantId, workspaceId, cycleId, onFinished }: {
  tenantId: string; workspaceId: string; cycleId: string; onFinished: (message: string) => void;
}) {
  const base = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycleId)}`;
  const [state, setState] = useState<EqubCycleCloseout>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  async function load() {
    try { setState(await equbRequest<EqubCycleCloseout>(`${base}/closeout`)); }
    catch (e) { setError(e instanceof Error ? e.message : "We couldn't load the close-out."); }
  }
  useEffect(() => { void load(); }, [base]);

  async function finish() {
    if (lock.current) return;
    lock.current = true; setPending(true); setError("");
    try {
      await equbRequest(`${base}/finish`, {}, "POST");
      onFinished("EQUB finished. It is now part of your history.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't finish this EQUB.");
      await load();
    } finally { lock.current = false; setPending(false); }
  }

  if (error && !state) return <Notice tone="error">{error}</Notice>;
  if (!state) return <SectionCard title="Finish EQUB"><LoadingState label="Checking what's left..." /></SectionCard>;

  const stepHref = {
    draw: equbPath(tenantId, "draw", workspaceId, cycleId),
    payout: equbPath(tenantId, "payouts", workspaceId, cycleId),
    contributions: equbPath(tenantId, "savings", workspaceId, cycleId),
    reconcile: equbPath(tenantId, "reconcile", workspaceId, cycleId),
    distribute: equbPath(tenantId, "reconcile", workspaceId, cycleId),
  };
  const order: Array<"draw" | "payout" | "contributions" | "reconcile" | "distribute"> = ["draw", "payout", "contributions", "reconcile", "distribute"];

  return <SectionCard title="Finish EQUB">
    {error && <Notice tone="error">{error}</Notice>}
    <ol className="closeout-steps">
      {order.map(key => {
        const done = state.steps[key].done;
        const isNext = state.nextStep === key;
        const detail = key === "draw" ? (done ? "All rounds drawn" : `${state.steps.draw.remaining} round${state.steps.draw.remaining === 1 ? "" : "s"} still to draw`)
          : key === "payout" ? (done ? "All winners paid" : `${state.steps.payout.remaining} winner${state.steps.payout.remaining === 1 ? "" : "s"} still to pay`)
          : key === "contributions" ? (done ? "Nothing outstanding" : `${money(state.steps.contributions.outstandingAmount, state.currency)} still owed`)
          : key === "reconcile" ? (done ? "Reconciled" : "Collected and paid-out totals not yet reconciled")
          : (done ? (Number(state.steps.distribute.netIncome) > 0 ? "Net income distributed" : "No net income to distribute") : `${money(state.steps.distribute.netIncome, state.currency)} net income to pay out`);
        return <li key={key} className={`closeout-step${done ? " closeout-step--done" : isNext ? " closeout-step--next" : ""}`}>
          <span className="closeout-mark" aria-hidden="true">{done ? "✓" : "•"}</span>
          <span className="closeout-body">
            <span className="closeout-label">{STEP_LABEL[key]}</span>
            <span className="closeout-detail">{detail}</span>
          </span>
          {isNext && key !== "reconcile" && key !== "distribute" && <a className="ui-button ui-button--secondary" href={stepHref[key]}>Go</a>}
        </li>;
      })}
    </ol>
    {state.canFinish
      ? <div className="ui-actions" style={{ marginTop: "1rem" }}>
          <Button variant="primary" disabled={pending} onClick={() => void finish()}>{pending ? "Finishing..." : "Finish EQUB"}</Button>
        </div>
      : null}
    <style jsx>{`
      .closeout-steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.5rem; }
      .closeout-step {
        display: flex; align-items: center; gap: 0.75rem;
        padding: 0.65rem 0.85rem; border: 1px solid var(--ui-border, #e5e7eb); border-radius: 0.5rem;
      }
      .closeout-step--next { border-color: var(--ui-primary, #087ea4); background: var(--ui-surface-muted, #f9fafb); }
      .closeout-step--done { opacity: 0.6; }
      .closeout-mark {
        width: 1.4rem; height: 1.4rem; flex-shrink: 0; border-radius: 50%;
        display: inline-flex; align-items: center; justify-content: center; font-size: 0.8rem; font-weight: 700;
        background: var(--ui-selected, #e0f2fe); color: var(--ui-primary, #087ea4);
      }
      .closeout-body { display: flex; flex-direction: column; flex: 1; min-width: 0; }
      .closeout-label { font-weight: 600; font-size: 0.95rem; }
      .closeout-detail { font-size: 0.82rem; color: var(--ui-muted, #6b7280); }
    `}</style>
  </SectionCard>;
}
