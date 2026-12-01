"use client";
import { SectionCard, EmptyState } from "../../components/ui";
import type { MemberSavingCycle } from "./member-savings";
import { useT } from "../../i18n/client";

function money(value?: string, currency = "ETB") {
  return new Intl.NumberFormat("en-ET", { style: "currency", currency, maximumFractionDigits: 0 })
    .format(Number(value ?? 0));
}

/**
 * A member's own standing in their current EQUB cycle: how much they have saved,
 * what they still owe, any penalty, and a donut of their own rounds (paid vs left).
 * It intentionally shows only this member's figures — never the whole cycle.
 */
export function MemberOverview({ cycles, selectedCycleId }: { cycles: MemberSavingCycle[]; selectedCycleId?: string }) { const t = useT();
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
    positions.reduce((total, position) => total + Number(value(position) ?? 0), 0);
  const roundsByNumber = new Map<string, MemberSavingCycle["rounds"]>();
  for (const position of positions) for (const round of position.rounds) {
    const key = round.roundNo === null ? round.obligationId : String(round.roundNo);
    roundsByNumber.set(key, [...(roundsByNumber.get(key) ?? []), round]);
  }

  const roundsTotal = roundsByNumber.size;
  const roundsPaid = [...roundsByNumber.values()].filter(rounds => rounds.every(round => round.status === "PAID")).length;
  const roundsRemaining = Math.max(0, roundsTotal - roundsPaid);
  const paidPct = roundsTotal ? (roundsPaid / roundsTotal) * 100 : 0;
  const chartBackground = roundsTotal
    ? `conic-gradient(#16845b 0% ${paidPct}%, #90a4b5 ${paidPct}% 100%)`
    : "var(--ui-border)";

  const metrics = [
    { label: t("Saved so far"), value: money(String(sum(position => position.paidAmount)), selectedCycle.currency), hint: t("of {amount} expected", { amount: money(String(sum(position => position.expectedAmount)), selectedCycle.currency) }), tone: "green" },
    { label: t("Still to pay"), value: money(String(sum(position => position.outstandingAmount)), selectedCycle.currency), hint: t("across your rounds"), tone: "amber" },
    { label: t("Penalty owed"), value: money(String(sum(position => position.penaltyOutstandingAmount)), selectedCycle.currency), hint: t("outstanding penalties"), tone: "amber" },
    ...(sum(position => position.additionalChargedAmount) > 0
      ? [{ label: t("Additional saving"), value: money(String(sum(position => position.additionalOutstandingAmount)), selectedCycle.currency), hint: t("of {amount} charged", { amount: money(String(sum(position => position.additionalChargedAmount)), selectedCycle.currency) }), tone: "amber" }]
      : []),
    { label: t("Rounds paid"), value: t("{paid} of {total}", { paid: roundsPaid, total: roundsTotal }), hint: t("{count} remaining", { count: roundsRemaining }), tone: "blue" },
  ];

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

    <div className="equb-overview-panels edir-dashboard-lower-grid">
      <SectionCard title={t("Your rounds")}>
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
    </div>

    <style jsx>{`
      .equb-live-overview .equb-overview-metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .equb-overview-panels { margin-top: 1rem; }
      .equb-round-progress { display: flex; align-items: center; justify-content: center; gap: 2rem; min-height: 190px; }
      .equb-round-chart { display: grid; width: 154px; height: 154px; flex: 0 0 154px; place-items: center; border-radius: 50%; }
      .equb-round-chart-center { display: flex; width: 100px; height: 100px; flex-direction: column; align-items: center; justify-content: center; border-radius: 50%; background: var(--ui-surface); }
      .equb-round-chart-center strong { font-size: 1.7rem; line-height: 1.1; }
      .equb-round-chart-center span { color: var(--ui-muted); font-size: 0.8rem; }
      .equb-round-legend { display: flex; flex-direction: column; gap: 0.8rem; margin: 0; padding: 0; list-style: none; }
      .equb-round-legend li { display: flex; min-width: 180px; align-items: center; justify-content: space-between; gap: 1rem; }
      .equb-round-legend-label { display: inline-flex; align-items: center; gap: 0.55rem; }
      .equb-round-legend-label i { width: 0.7rem; height: 0.7rem; border-radius: 50%; }
      @media (max-width: 760px) {
        .equb-live-overview .equb-overview-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .equb-round-progress { gap: 1rem; }
      }
      @media (max-width: 480px) {
        .equb-live-overview .equb-overview-metrics { grid-template-columns: 1fr; }
        .equb-round-progress { flex-direction: column; padding: 0.5rem 0; }
      }
    `}</style>
  </div>;
}
