import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  drawQueryKey,
  fetchBuyRequests,
  fetchEligiblePositions,
} from "../draw-data";
import type { DrawScope, EligiblePosition } from "../types";

// Standings and buy requests for one round, as the web sell dialog reads them.
export function useSellRound(scope: DrawScope, round: number) {
  const queryClient = useQueryClient();
  const key = [...drawQueryKey(scope), "sell", round] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [standings, requests] = await Promise.all([
        fetchEligiblePositions(scope, round),
        fetchBuyRequests(scope, round),
      ]);
      return { standings, requests };
    },
    retry: false,
  });

  const standings = useMemo(() => query.data?.standings ?? [], [query.data]);
  const requests = useMemo(() => query.data?.requests ?? [], [query.data]);
  const byPosition = useMemo(
    () => new Map(standings.map((p) => [p.positionNumber, p])),
    [standings],
  );

  // Registered buyers in registration order, with where each stands this round.
  const registered = useMemo(
    () => requests.map((request) => ({ request, position: byPosition.get(request.requesterPosition) })),
    [requests, byPosition],
  );
  const ready = useMemo(
    () =>
      registered
        .filter((row) => row.position?.isEligible)
        .map((row) => row.position as EligiblePosition),
    [registered],
  );
  // A request can come before the round is paid; only a past win or an
  // unfinished share keeps a position from registering.
  const canRegister = useMemo(
    () =>
      standings.filter(
        (p) =>
          p.reason !== "ALREADY_WON" &&
          p.reason !== "SHARES_INCOMPLETE" &&
          !requests.some((r) => r.requesterPosition === p.positionNumber),
      ),
    [standings, requests],
  );
  const eligible = useMemo(() => standings.filter((p) => p.isEligible), [standings]);

  return {
    query,
    registered,
    ready,
    canRegister,
    eligible,
    reload: () => queryClient.invalidateQueries({ queryKey: key }),
  };
}
