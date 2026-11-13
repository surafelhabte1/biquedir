import { Subject, Observable, filter, map } from "rxjs";
import type { MessageEvent } from "@nestjs/common";

export type DrawEvent =
  | { kind: "spinning"; cycleId: string; round: number }
  | { kind: "winner"; cycleId: string; round: number; positionNumber: number; memberName: string }
  | { kind: "confirmed"; cycleId: string; round: number; positionNumber: number; memberName: string };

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
