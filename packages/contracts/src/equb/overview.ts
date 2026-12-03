import type { EqubCycleOverview } from "./index.ts";

export type EqubOverviewStepKey =
  | "setup"
  | "members"
  | "bylaws"
  | "collection"
  | "draw"
  | "payout"
  | "reconcile";

export function getEqubOverviewSteps(
  overview: EqubCycleOverview,
): { key: EqubOverviewStepKey; done: boolean }[] {
  const { cycle, participants, contributions, roundProgress } = overview;
  const lifecycleStatus = cycle.lifecycleStatus.toUpperCase();
  const finishedCycle = [
    "COMPLETED",
    "CLOSED",
    "CANCELLED",
    "ARCHIVED",
    "FINISHED",
  ].includes(lifecycleStatus);
  const closedCycle = ["CLOSED", "CANCELLED", "ARCHIVED"].includes(
    lifecycleStatus,
  );
  const collectionComplete =
    Number(contributions.expectedAmount) > 0 &&
    Number(contributions.outstandingAmount) <= 0;

  const steps: { key: EqubOverviewStepKey; done: boolean }[] = [
    { key: "setup", done: true },
    { key: "members", done: participants.positions > 0 },
    { key: "bylaws", done: Boolean(cycle.snapshot?.versionNo) },
    { key: "collection", done: collectionComplete || finishedCycle },
    {
      key: "draw",
      done:
        (roundProgress.total > 0 && roundProgress.remaining === 0) ||
        finishedCycle,
    },
    {
      key: "payout",
      done:
        (roundProgress.total > 0 &&
          roundProgress.finished === roundProgress.total) ||
        closedCycle,
    },
    { key: "reconcile", done: finishedCycle },
  ];

  return steps;
}

export function subtractMoneyAmounts(income: string, expenses: string) {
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
