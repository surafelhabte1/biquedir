import { Subject, Observable, filter, map } from "rxjs";
import type { MessageEvent } from "@nestjs/common";

export type DrawEvent =
  | { kind: "spinning"; cycleId: string; round: number }
  | { kind: "countdown"; cycleId: string; round: number; countdown: 1 | 2 | 3 | 4 | 5 }
  | { kind: "draw-start"; cycleId: string; round: number; positionNumber: number; memberName: string }
  | { kind: "winner"; cycleId: string; round: number; positionNumber: number; memberName: string }
  | { kind: "confirmed"; cycleId: string; round: number; positionNumber: number; memberName: string }
  | { kind: "positions-changed"; cycleId: string }
  | { kind: "round-changed"; cycleId: string; round: number }
  | { kind: "winner-dismissed"; cycleId: string; round: number };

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
