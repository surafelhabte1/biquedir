import type { EqubCycleOverview } from "../../../../../packages/contracts/src/equb/index";
import { Button, SectionCard } from "../../components/ui";
import { money } from "../../components/ui/format";
import { useT } from "../../i18n/client";

const roundStatuses = [
  { key: "awaitingSignature", label: "Awaiting", color: "#a76a00" },
  { key: "finished", label: "Finished", color: "#16845b" },
  { key: "remaining", label: "Remaining", color: "#90a4b5" },
] as const;

function subtractMoneyAmounts(income: string, expenses: string) {
  const toTenThousandths = (value: string) => {
    const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
    if (!match) return 0n;
    const fraction = (match[3] ?? "").padEnd(4, "0").slice(0, 4);
    const amount = BigInt(match[2]) * 10_000n + BigInt(fraction);
    return match[1] ? -amount : amount;
  };
  const net = toTenThousandths(income) - toTenThousandths(expenses);
  const absolute = net < 0n ? -net : net;
  const whole = absolute / 10_000n;
  const fraction = String(absolute % 10_000n).padStart(4, "0");
  return `${net < 0n ? "-" : ""}${whole}.${fraction}`;
}

export function CycleOverviewDashboard({ overview, savingsHref, payoutsHref, drawHref, setupHref, membersHref, bylawsHref, reconcileHref, onStartCollecting, canStartCollecting = false, startPending = false }: {
  overview: EqubCycleOverview;
  savingsHref: string;
  payoutsHref: string;
  drawHref: string;
  setupHref: string;
  membersHref: string;
  bylawsHref: string;
  reconcileHref: string;
  onStartCollecting?: () => void;
  canStartCollecting?: boolean;
  startPending?: boolean;
}) {
  const t = useT();
  const { cycle, participants, contributions, roundProgress } = overview;
  let start = 0;
  const segments = roundStatuses.map(({ key, color }) => {
    const end = roundProgress.total ? start + roundProgress[key] / roundProgress.total * 100 : start;
    const segment = `${color} ${start}% ${end}%`;
    start = end;
    return segment;
  });
  const chartBackground = roundProgress.total
    ? `conic-gradient(${segments.join(", ")})`
    : "var(--ui-border)";
  const netIncome = subtractMoneyAmounts(overview.income.amount, overview.expenses.amount);
  const netIncomeTone = netIncome.startsWith("-") ? "amber" : "green";
  const finishedCycle = ["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"].includes(cycle.lifecycleStatus.toUpperCase());
  const closedCycle = ["CLOSED", "CANCELLED", "ARCHIVED"].includes(cycle.lifecycleStatus.toUpperCase());
  const collectionComplete = Number(contributions.expectedAmount) > 0 && Number(contributions.outstandingAmount) <= 0;
  const flowSteps = [
    { label: "Setup", href: setupHref, done: true },
    { label: "Members", href: membersHref, done: participants.positions > 0 },
    { label: "Bylaws", href: bylawsHref, done: !!cycle.snapshot?.versionNo },
    { label: "Collection", href: savingsHref, done: collectionComplete || finishedCycle },
    { label: "Draw", href: drawHref, done: (roundProgress.total > 0 && roundProgress.remaining === 0) || finishedCycle },
    { label: "Payout/signatures", href: payoutsHref, done: (roundProgress.total > 0 && roundProgress.finished === roundProgress.total) || closedCycle },
    { label: "Reconcile and close", href: reconcileHref, done: finishedCycle },
  ].filter(step => !step.done).slice(0, 4);

  const metrics = [
    { label: "Collected", value: money(contributions.collectedAmount, contributions.currency), hint: t("of {amount} expected", { amount: money(contributions.expectedAmount, contributions.currency) }), tone: "green", hero: true },
    { label: "Members", value: participants.people.toLocaleString(), hint: t("{count} active positions", { count: participants.positions.toLocaleString() }), tone: "blue" },
    { label: "Outstanding contributions", value: money(contributions.outstandingAmount, contributions.currency), hint: t("{count} overdue", { count: contributions.missedCount.toLocaleString() }), tone: "amber" },
    { label: "Paid out", value: money(overview.payouts.fulfilledAmount, overview.payouts.currency), hint: t("to winners so far"), tone: "blue" },
    { label: "Total income", value: money(overview.income.amount, overview.income.currency), hint: t("{count} recorded", { count: overview.income.count.toLocaleString() }), tone: "blue" },
    { label: "Total expense", value: money(overview.expenses.amount, overview.expenses.currency), hint: t("{count} recorded", { count: overview.expenses.count.toLocaleString() }), tone: "amber" },
    { label: "Net revenue", value: money(netIncome, overview.income.currency), hint: t("Total income less total expense"), tone: netIncomeTone },
  ] as { label: string; value: string; hint: string; tone: string; hero?: boolean }[];

  return <div className="ui-workflow equb-live-overview edir-live-dashboard">
    <section className="member-dashboard-metrics edir-dashboard-metrics equb-overview-metrics" aria-label={t("EQUB summary")}>
      {metrics.map(metric => <article className={`member-dashboard-metric member-dashboard-metric--${metric.tone}${metric.hero ? " equb-overview-metric--hero" : ""}`} key={metric.label}>
        <span>{t(metric.label)}</span><strong>{metric.value}</strong><small>{metric.hint}</small>
      </article>)}
    </section>

    <div className="equb-overview-panels edir-dashboard-lower-grid">
      <SectionCard title="Round progress">
        <div className="equb-round-progress">
          <div className="equb-round-chart" aria-hidden="true" style={{ background: chartBackground }}>
            <div className="equb-round-chart-center"><strong>{roundProgress.total}</strong><span>{t("rounds")}</span></div>
          </div>
          <ul className="equb-round-legend" aria-label={t("Round counts")}>
            {roundStatuses.map(({ key, label, color }) => <li key={key}>
              <span className="equb-round-legend-label"><i aria-hidden="true" style={{ background: color }} />{t(label)}</span>
              <span className="equb-round-legend-value">
                <strong>{roundProgress[key]}</strong>
                {roundProgress.total ? <em>{Math.round(roundProgress[key] / roundProgress.total * 100)}%</em> : null}
              </span>
            </li>)}
          </ul>
        </div>
      </SectionCard>

      <SectionCard title="Next steps" actions={canStartCollecting && onStartCollecting
        ? <Button variant="primary" disabled={startPending} onClick={onStartCollecting}>{startPending ? t("Starting…") : t("Next step")}</Button>
        : undefined}>
        {flowSteps.length ? <ol className="equb-next-steps">
          {flowSteps.map((step, index) => <li className={index === 0 ? "is-next" : "is-upcoming"} key={step.label}>
            <a href={step.href}>
              <span>{t(step.label)}</span>
              <span className="equb-next-step-state">{index === 0 ? t("Next") : t("Upcoming")}</span>
            </a>
          </li>)}
        </ol> : <p className="ui-muted equb-next-steps-complete">{t("All steps are complete.")}</p>}
      </SectionCard>
    </div>

    <style jsx>{`
      .equb-live-overview .equb-overview-metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .equb-overview-metrics :global(.equb-overview-metric--hero) {
        border-color: #bfe6d2;
        border-top-color: #16845b;
        background: linear-gradient(145deg, #eefaf3 0%, #e4f6ec 100%);
        box-shadow: 0 6px 18px rgb(22 132 91 / 12%);
      }
      .equb-overview-metrics :global(.equb-overview-metric--hero) > span { color: #1f6e50; }
      .equb-overview-metrics :global(.equb-overview-metric--hero) > strong { color: #0f5c3d; }
      .equb-overview-metrics :global(.equb-overview-metric--hero) > small { color: #3f8565; }
      .equb-overview-panels { margin-top: 1rem; }
      .equb-round-legend-value { display: inline-flex; align-items: baseline; gap: 0.4rem; }
      .equb-round-legend-value em { color: var(--ui-muted); font-size: 0.78rem; font-style: normal; font-weight: 500; }
      .equb-round-progress { display: flex; align-items: center; justify-content: center; gap: 2rem; min-height: 190px; }
      .equb-round-chart { display: grid; width: 154px; height: 154px; flex: 0 0 154px; place-items: center; border-radius: 50%; }
      .equb-round-chart-center { display: flex; width: 100px; height: 100px; flex-direction: column; align-items: center; justify-content: center; border-radius: 50%; background: var(--ui-surface); }
      .equb-round-chart-center strong { font-size: 1.7rem; line-height: 1.1; }
      .equb-round-chart-center span { color: var(--ui-muted); font-size: 0.8rem; }
      .equb-round-legend { display: flex; flex-direction: column; gap: 0.8rem; margin: 0; padding: 0; list-style: none; }
      .equb-round-legend li { display: flex; min-width: 180px; align-items: center; justify-content: space-between; gap: 1rem; }
      .equb-round-legend-label { display: inline-flex; align-items: center; gap: 0.55rem; }
      .equb-round-legend-label i { width: 0.7rem; height: 0.7rem; border-radius: 50%; }
      .equb-next-steps { display: flex; flex-direction: column; gap: 0; margin: 0; padding: 0; list-style: none; }
      .equb-next-steps li { border-bottom: 1px solid var(--ui-border); }
      .equb-next-steps li:last-child { border-bottom: 0; }
      .equb-next-steps a { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; padding: 0.72rem 0; color: var(--ui-text); font-weight: 600; text-decoration: none; }
      .equb-next-steps li.is-next a { color: var(--ui-primary-hover); }
      .equb-next-steps a:hover { text-decoration: underline; }
      .equb-next-steps a:focus-visible { outline: 2px solid var(--ui-focus); outline-offset: 3px; }
      .equb-next-step-state { flex: 0 0 auto; color: var(--ui-muted); font-size: 0.75rem; font-weight: 500; }
      .equb-next-steps-complete { margin: 0; }
      @media (max-width: 1050px) {
        .equb-live-overview .equb-overview-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      }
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
