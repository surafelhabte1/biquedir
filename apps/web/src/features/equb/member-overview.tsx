"use client";
import { SectionCard, EmptyState, StatusBadge } from "../../components/ui";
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
export function MemberOverview({ cycles }: { cycles: MemberSavingCycle[] }) {
  const t = useT();
  // Prefer the live cycle; fall back to the most recent one on record.
  const cycle = cycles.find(c => ["ACTIVE", "READY"].includes(c.cycleStatus)) ?? cycles[0];
  if (!cycle) return <EmptyState title={t("No EQUB yet")}>{t("You are not part of any EQUB cycle.")}</EmptyState>;

  const roundsTotal = cycle.rounds.length;
  const roundsPaid = cycle.rounds.filter(r => r.status === "PAID").length;
  const roundsRemaining = Math.max(0, roundsTotal - roundsPaid);
  const paidPct = roundsTotal ? (roundsPaid / roundsTotal) * 100 : 0;
  const chartBackground = roundsTotal
    ? `conic-gradient(#16845b 0% ${paidPct}%, #90a4b5 ${paidPct}% 100%)`
    : "var(--ui-border)";

  const metrics = [
    { label: t("Saved so far"), value: money(cycle.paidAmount, cycle.currency), hint: t("of {amount} expected", { amount: money(cycle.expectedAmount, cycle.currency) }), tone: "green" },
    { label: t("Still to pay"), value: money(cycle.outstandingAmount, cycle.currency), hint: t("across your rounds"), tone: "amber" },
    { label: t("Penalty owed"), value: money(cycle.penaltyOutstandingAmount, cycle.currency), hint: t("outstanding penalties"), tone: "amber" },
    { label: t("Rounds paid"), value: t("{paid} of {total}", { paid: roundsPaid, total: roundsTotal }), hint: t("{count} remaining", { count: roundsRemaining }), tone: "blue" },
  ];

  const legend = [
    { label: t("Paid"), color: "#16845b", value: roundsPaid },
    { label: t("Remaining"), color: "#90a4b5", value: roundsRemaining },
  ];

  return <div className="ui-workflow equb-live-overview edir-live-dashboard">
    <h3 style={{ display: "flex", alignItems: "center", gap: "0.5rem", margin: "0 0 0.75rem 0", fontSize: "1rem", fontWeight: 600 }}>
      <span>{cycle.cycleName} · {t("Position {number}", { number: cycle.participationNo })}</span>
      <StatusBadge status={cycle.cycleStatus} />
    </h3>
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
