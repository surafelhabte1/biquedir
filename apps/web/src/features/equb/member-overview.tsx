"use client";
import { SectionCard, EmptyState, StatusBadge } from "../../components/ui";
import type { MemberSavingCycle } from "./member-savings";
import { useT } from "../../i18n/client";
import { equbPath } from "./presentation";

function money(value?: string, currency = "ETB") {
  return new Intl.NumberFormat("en-ET", { style: "currency", currency, maximumFractionDigits: 0 })
    .format(Number(value ?? 0));
}

/**
 * A member's own standing in their current EQUB cycle: how much they have saved,
 * what they still owe, any penalty, and a donut of their own rounds (paid vs left).
 * It intentionally shows only this member's figures — never the whole cycle.
 */
export function MemberOverview({ cycles, selectedCycleId, tenantId, workspaceId }: { cycles: MemberSavingCycle[]; selectedCycleId?: string; tenantId: string; workspaceId?: string }) { const t = useT();
  // Show the cycle the member selected (e.g. opened from History); otherwise prefer the live
  // cycle and fall back to the most recent one on record. The whole workspace follows this one
  // cycle, so Overview, Collections and Draw always agree on which cycle is in view.
  const selectedCycle = (selectedCycleId && cycles.find(c => c.cycleId === selectedCycleId))
    ?? cycles.find(c => ["ACTIVE", "READY"].includes(c.cycleStatus))
    ?? cycles[0];
  if (!selectedCycle) return <EmptyState title={t("No EQUB yet")}>{t("You are not part of any EQUB cycle.")}</EmptyState>;

  // The API returns one entry per position. Summarize every position in the selected cycle so
  // members with multiple seats see their full personal balance, not whichever position came first.
  const positions = [...new Map(cycles
    .filter(item => item.cycleId === selectedCycle.cycleId)
    .map(item => [item.cycleParticipationId, item])).values()];
  const sum = (value: (position: MemberSavingCycle) => string | undefined) =>
    positions.reduce((total, position) => total + Number(value(position) ?? 0) * (position.myShare ?? 1), 0);
  const totalPaid = sum(position => position.paidAmount)
    + sum(position => position.additionalPaidAmount)
    + sum(position => position.penaltyPaidAmount)
    + sum(position => position.advancePaidAmount);
  const roundsTotal = Math.max(0, ...positions.map(position => position.totalRounds ?? 0));
  const baseRoundAmount = sum(position => position.savingPerRound) * roundsTotal;
  const expectedFutureAdditional = positions.reduce((total, position) => {
    const openedRounds = new Set(position.rounds.map(round => round.roundNo).filter((roundNo): roundNo is number => roundNo !== null)).size;
    const unopenedRounds = Math.max(0, roundsTotal - openedRounds);
    return total + Number(position.additionalPerRound ?? 0) * unopenedRounds * (position.myShare ?? 1);
  }, 0);
  const remainingBase = baseRoundAmount - sum(position => position.paidAmount) - sum(position => position.advanceSavingPaidAmount ?? position.advancePaidAmount);
  const remainingFutureAdditional = expectedFutureAdditional - sum(position => position.advanceAdditionalPaidAmount);
  const totalRemaining = Math.max(0, remainingBase) + Math.max(0, remainingFutureAdditional)
    + sum(position => position.additionalOutstandingAmount)
    + sum(position => position.penaltyOutstandingAmount);
  const roundsPaid = Array.from({ length: roundsTotal }, (_, index) => index + 1)
    .filter(roundNo => positions.every(position => {
      const openedRound = position.rounds.find(round => round.roundNo === roundNo);
      return openedRound?.status === "PAID" || position.advancePaidRounds?.includes(roundNo) === true;
    })).length;
  const roundsRemaining = Math.max(0, roundsTotal - roundsPaid);
  const paidPct = roundsTotal ? (roundsPaid / roundsTotal) * 100 : 0;
  const chartBackground = roundsTotal
    ? `conic-gradient(#16845b 0% ${paidPct}%, #90a4b5 ${paidPct}% 100%)`
    : "var(--ui-border)";

  const metrics = [
    { label: t("Total paid"), value: money(String(totalPaid), selectedCycle.currency), hint: t("Confirmed payments"), tone: "green" },
    { label: t("Total remaining"), value: money(String(totalRemaining), selectedCycle.currency), hint: t("Remaining across all rounds"), tone: "amber" },
  ];

  const dueRounds = new Map<number, { outstanding: number; status: string }>();
  for (const position of positions) for (const round of position.rounds) {
    if (round.roundNo === null) continue;
    const current = dueRounds.get(round.roundNo) ?? { outstanding: 0, status: "UNPAID" };
    const share = position.myShare ?? 1;
    current.outstanding += (Number(round.outstandingAmount)
      + Number(round.additionalOutstandingAmount ?? 0)
      + Number(round.penaltyOutstandingAmount ?? 0)) * share;
    if (round.status === "IN_REVIEW" || (current.status !== "IN_REVIEW" && round.status === "PARTIALLY_PAID")) {
      current.status = round.status;
    }
    dueRounds.set(round.roundNo, current);
  }
  const unpaidRounds = [...dueRounds.entries()]
    .filter(([, round]) => round.outstanding > 0)
    .sort(([first], [second]) => first - second);

  const legend = [
    { label: t("Paid"), color: "#16845b", value: roundsPaid },
    { label: t("Remaining"), color: "#90a4b5", value: roundsRemaining },
  ];

  return <div className="ui-workflow equb-live-overview edir-live-dashboard">
    <section className="member-dashboard-metrics edir-dashboard-metrics equb-overview-metrics" aria-label={t("Your EQUB summary")}>
      {metrics.map(metric => <article className={`member-dashboard-metric member-dashboard-metric--${metric.tone}`} key={metric.label}>
        <span>{t(metric.label)}</span><strong>{metric.value}</strong><small>{metric.hint}</small>
      </article>)}
    </section>

    <div className="member-overview-lower">
      <SectionCard title={t("Round progress")}>
        <div className="equb-round-progress">
          <div className="equb-round-chart" aria-hidden="true" style={{ background: chartBackground }}>
            <div className="equb-round-chart-center"><strong>{roundsTotal}</strong><span>{t("rounds")}</span></div>
          </div>
          <ul className="equb-round-legend" aria-label={t("Your round counts")}>
            {legend.map(item => <li key={item.label}>
              <span className="equb-round-legend-label"><i aria-hidden="true" style={{ background: item.color }} />{t(item.label)}</span>
              <strong>{item.value}</strong>
            </li>)}
          </ul>
        </div>
      </SectionCard>
      <SectionCard title={t("Due payments")}>
        {unpaidRounds.length ? <>
          <ul className="member-due-rounds">
            {unpaidRounds.map(([roundNo, round]) => {
              return <li key={roundNo}>
                <span>{t("Round {number}", { number: roundNo })}</span>
                <strong>{money(String(round.outstanding), selectedCycle.currency)}</strong>
                <StatusBadge status={round.status} label={round.status === "PARTIALLY_PAID" ? t("Partially paid") : undefined} />
              </li>;
            })}
          </ul>
          <a className="ui-button ui-button--primary member-open-collections" href={equbPath(tenantId, "savings", workspaceId, selectedCycle.cycleId)}>{t("Open collections")}</a>
        </> : <p className="ui-muted member-no-payment-needed">{t("No opened rounds have an unpaid balance.")}</p>}
      </SectionCard>
    </div>

    <style jsx>{`
      .equb-live-overview .equb-overview-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .member-overview-lower { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: stretch; gap: 1rem; margin-top: 1rem; }
      .member-overview-lower > :global(.ui-card) { min-width: 0; margin: 0; }
      .member-due-rounds { display: grid; gap: 0.65rem; margin: 0; padding: 0; list-style: none; }
      .member-due-rounds li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 0.75rem; padding: 0.6rem 0; border-bottom: 1px solid var(--ui-border); }
      .member-due-rounds li strong { white-space: nowrap; }
      .member-open-collections { margin-top: 1rem; }
      .member-no-payment-needed { margin: 0; }
      .equb-round-progress { display: flex; align-items: center; justify-content: center; gap: 2rem; min-height: 190px; animation: none; transition: none; }
      .equb-round-chart { display: grid; width: 154px; height: 154px; flex: 0 0 154px; place-items: center; border-radius: 50%; animation: none; transition: none; }
      .equb-round-chart-center { display: flex; width: 100px; height: 100px; flex-direction: column; align-items: center; justify-content: center; border-radius: 50%; background: var(--ui-surface); }
      .equb-round-chart-center strong { font-size: 1.7rem; line-height: 1.1; }
      .equb-round-chart-center span { color: var(--ui-muted); font-size: 0.8rem; }
      .equb-round-legend { display: flex; flex-direction: column; gap: 0.8rem; margin: 0; padding: 0; list-style: none; }
      .equb-round-legend li { display: flex; min-width: 180px; align-items: center; justify-content: space-between; gap: 1rem; }
      .equb-round-legend-label { display: inline-flex; align-items: center; gap: 0.55rem; }
      .equb-round-legend-label i { width: 0.7rem; height: 0.7rem; border-radius: 50%; }
      @media (max-width: 760px) {
        .equb-live-overview .equb-overview-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .member-overview-lower { grid-template-columns: 1fr; }
        .equb-round-progress { gap: 1rem; }
      }
      @media (max-width: 480px) {
        .equb-live-overview .equb-overview-metrics { grid-template-columns: 1fr; }
        .equb-round-progress { flex-direction: column; padding: 0.5rem 0; }
        .member-due-rounds li { grid-template-columns: minmax(0, 1fr) auto; }
        .member-due-rounds li :global([data-slot="badge"]) { grid-column: 1 / -1; justify-self: start; }
      }
    `}</style>
  </div>;
}
