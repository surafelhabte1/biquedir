import { Subject, Observable, filter, map } from "rxjs";
import type { MessageEvent } from "@nestjs/common";

export type DrawEvent =
  | { kind: "spinning"; cycleId: string; round: number }
  | { kind: "draw-start"; cycleId: string; round: number; positionNumber: number; memberName: string }
  | { kind: "winner"; cycleId: string; round: number; positionNumber: number; memberName: string }
  | { kind: "confirmed"; cycleId: string; round: number; positionNumber: number; memberName: string }
  | { kind: "positions-changed"; cycleId: string }
  | { kind: "round-changed"; cycleId: string; round: number }
  | { kind: "winner-dismissed"; cycleId: string; round?: number }
  | { kind: "countdown"; cycleId: string; round: number; countdown: 1 | 2 | 3 | 4 | 5 };

/**
 * A draw event sent by an officer's screen, checked field by field. The cycle always comes
 * from the URL, never from the body. Returns undefined for anything unexpected.
 */
export function drawEventFrom(input: unknown, cycleId: string): DrawEvent | undefined {
  if (!input || typeof input !== "object") return undefined;
  const value = input as Record<string, unknown>;
  const round = Number(value.round);
  const hasRound = Number.isInteger(round) && round >= 0 && round < 10_000;
  const position = Number(value.positionNumber);
  const hasPosition = Number.isInteger(position) && position >= 1 && position < 100_000;
  const memberName = typeof value.memberName === "string" ? value.memberName.slice(0, 200) : "";
  switch (value.kind) {
    case "positions-changed":
      return { kind: "positions-changed", cycleId };
    case "spinning":
    case "round-changed":
      return hasRound ? { kind: value.kind, cycleId, round } : undefined;
    case "winner-dismissed":
      // The web sends it without a round when none is selected.
      return hasRound ? { kind: "winner-dismissed", cycleId, round } : { kind: "winner-dismissed", cycleId };
    case "countdown": {
      const countdown = Number(value.countdown);
      return hasRound && [1, 2, 3, 4, 5].includes(countdown) ? { kind: "countdown", cycleId, round, countdown: countdown as 1 | 2 | 3 | 4 | 5 } : undefined;
    }
    case "draw-start":
    case "winner":
    case "confirmed":
      return hasRound && hasPosition ? { kind: value.kind, cycleId, round, positionNumber: position, memberName } : undefined;
    default:
      return undefined;
  }
}

interface DrawEnvelope {
  tenantId: string;
  workspaceId: string;
  event: DrawEvent;
}

const bus = new Subject<DrawEnvelope>();

export function emitDrawEvent(tenantId: string, workspaceId: string, event: DrawEvent) {
  bus.next({ tenantId, workspaceId, event });
}

export function drawStream(tenantId: string, workspaceId: string, cycleId: string): Observable<MessageEvent> {
  return bus.pipe(
    filter(e => e.tenantId === tenantId && e.workspaceId === workspaceId && e.event.cycleId === cycleId),
    map(e => ({ data: e.event } as MessageEvent)),
  );
}
