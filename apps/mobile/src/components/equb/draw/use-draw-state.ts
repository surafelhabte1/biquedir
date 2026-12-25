import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  drawQueryKey,
  fetchCollectionRounds,
  fetchEligiblePositions,
  fetchPayoutHistory,
} from "./draw-data";
import {
  drawnStatuses,
  type DrawMode,
  type DrawRound,
  type DrawScope,
  type RoundWinner,
} from "./types";

// Members poll as a recovery path if the live draw stream disconnects.
const MEMBER_POLL_MS = 5000;

type DrawOverview = {
  rounds: DrawRound[];
  positionCount: number;
  currentRound?: number;
  winners: Map<number, RoundWinner>;
};

async function loadOverview(
  scope: DrawScope,
  upfront: boolean,
): Promise<DrawOverview> {
  const history = await fetchPayoutHistory(scope);
  let rounds: DrawRound[];
  let positionCount: number;
  let currentRound: number | undefined;
  if (upfront) {
    // UPFRONT draws one turn per position, not per savings round.
    const positions = await fetchEligiblePositions(scope, 1);
    rounds = positions.map((_, i) => ({
      roundNo: i + 1,
      label: `Turn ${i + 1}`,
    }));
    positionCount = positions.length;
  } else {
    const collection = await fetchCollectionRounds(scope);
    rounds = collection.rounds.map((r) => ({
      roundNo: r.roundNo,
      label: `Round ${r.roundNo}`,
    }));
    currentRound = collection.rounds.find((r) => r.isCurrent)?.roundNo;
    positionCount = collection.positionCount;
  }
  const winners = new Map<number, RoundWinner>();
  for (const row of history) {
    if (
      drawnStatuses.includes(row.status) &&
      row.positionNumber !== null &&
      Number.isInteger(row.positionNumber)
    ) {
      winners.set(row.period, {
        positionNumber: row.positionNumber,
        memberName: row.memberName,
        amount: row.amount,
      });
    }
  }
  return { rounds, positionCount, currentRound, winners };
}

export function useDrawState(
  scope: DrawScope,
  drawMode: DrawMode,
  canManage: boolean,
) {
  const upfront = drawMode === "UPFRONT";
  const queryClient = useQueryClient();
  const poll = canManage ? false : MEMBER_POLL_MS;

  const overview = useQuery({
    queryKey: [...drawQueryKey(scope), "overview", drawMode],
    queryFn: () => loadOverview(scope, upfront),
    refetchInterval: poll,
    retry: false,
  });

  const rounds = useMemo(() => overview.data?.rounds ?? [], [overview.data]);
  const winners = useMemo(
    () => overview.data?.winners ?? new Map<number, RoundWinner>(),
    [overview.data],
  );
  const positionCount = overview.data?.positionCount ?? 0;
  const [selectedRound, setSelectedRound] = useState<number | null>(null);
  // False until the round to show has been picked from the loaded overview,
  // so the screen does not flash a "no round" view first.
  const [roundReady, setRoundReady] = useState(false);

  // Pick the round to show. PER_ROUND stays on the round in view (even once
  // drawn) and otherwise opens the current or first undrawn round; UPFRONT
  // always targets the next undrawn turn.
  useEffect(() => {
    if (!overview.data) return;
    const undrawn = rounds.filter((r) => !winners.has(r.roundNo));
    setRoundReady(true);
    if (upfront) {
      setSelectedRound(undrawn[0]?.roundNo ?? null);
      return;
    }
    const current = overview.data.currentRound;
    const currentOpen = current && !winners.has(current) ? current : undefined;
    setSelectedRound((previous) =>
      previous !== null && rounds.some((r) => r.roundNo === previous)
        ? previous
        : (currentOpen ?? undrawn[0]?.roundNo ?? null),
    );
  }, [overview.data, rounds, winners, upfront]);

  const eligibleQuery = useQuery({
    queryKey: [...drawQueryKey(scope), "eligible", selectedRound],
    queryFn: () => fetchEligiblePositions(scope, selectedRound!),
    enabled: selectedRound !== null,
    refetchInterval: poll,
    retry: false,
  });
  const positions = useMemo(
    () => (selectedRound === null ? [] : (eligibleQuery.data ?? [])),
    [eligibleQuery.data, selectedRound],
  );
  const eligible = useMemo(
    () => positions.filter((p) => p.isEligible),
    [positions],
  );

  const isDrawnRound = selectedRound !== null && winners.has(selectedRound);
  const settledWinner =
    selectedRound !== null ? winners.get(selectedRound) : undefined;
  const drawnCount = rounds.filter((r) => winners.has(r.roundNo)).length;
  // Finished means every active position has won, not just every round opened so far.
  const allDrawn = upfront
    ? rounds.length > 0 && drawnCount >= rounds.length
    : positionCount > 0 && winners.size >= positionCount;
  const noRoundOpen = !upfront && rounds.length === 0;
  const hasDrawableRound =
    !upfront && rounds.some((r) => !winners.has(r.roundNo));
  const nobodyPaidYet =
    selectedRound !== null &&
    !isDrawnRound &&
    eligible.length === 0 &&
    positions.length > 0;

  const roundLabel = (no: number | null) =>
    no === null
      ? "Waiting for draw"
      : (rounds.find((r) => r.roundNo === no)?.label ?? `Round ${no}`);

  // One status both officers and members read, explaining what to do next.
  const emptyMessage = allDrawn
    ? "Draw complete — every position has won."
    : noRoundOpen
      ? "Open the first round in Collection to begin."
      : selectedRound === null
        ? "Open the next round in Collection to keep drawing."
        : nobodyPaidYet
          ? "Collect this round's payment in Collection first."
          : positions.length === 0
            ? "Add members to this cycle before drawing."
            : "";

  const headLabel = upfront
    ? allDrawn
      ? "All positions drawn"
      : `Drawn ${drawnCount} of ${rounds.length} · ${rounds.length - drawnCount} left`
    : !hasDrawableRound
      ? allDrawn
        ? "All positions drawn"
        : noRoundOpen
          ? "No round open yet"
          : "No round open to draw"
      : selectedRound === null
        ? "No round open to draw"
        : isDrawnRound
          ? `${roundLabel(selectedRound)} — drawn`
          : roundLabel(selectedRound);

  // Only rounds still to draw, plus the one in view so the picker never blanks.
  const roundOptions = rounds
    .filter((r) => !winners.has(r.roundNo) || r.roundNo === selectedRound)
    .map((r) => ({
      value: String(r.roundNo),
      label: `${r.label}${winners.has(r.roundNo) ? " — drawn" : ""}`,
    }));

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: drawQueryKey(scope) });

  return {
    upfront,
    overview,
    eligibleQuery,
    selectedRound,
    setSelectedRound,
    roundReady,
    positions,
    eligible,
    isDrawnRound,
    settledWinner,
    allDrawn,
    hasDrawableRound,
    emptyMessage,
    headLabel,
    roundOptions,
    roundLabel,
    refresh,
  };
}
