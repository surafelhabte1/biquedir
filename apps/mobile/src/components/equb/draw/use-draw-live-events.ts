import { useEffect, useRef } from "react";
import { streamDrawEvents } from "./draw-stream";
import type { DrawScope, DrawStreamEvent } from "./types";

const MAX_RETRY_MS = 30_000;

function waitToRetry(delay: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }

    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, delay);
    signal.addEventListener("abort", finish, { once: true });
    if (signal.aborted) finish();
  });
}

export function useDrawLiveEvents(
  scope: DrawScope,
  enabled: boolean,
  onEvent: (event: DrawStreamEvent) => void,
) {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled) return;

    const controller = new AbortController();
    let retryDelay = 1_000;
    let loggedDisconnect = false;

    const connect = async () => {
      while (!controller.signal.aborted) {
        try {
          await streamDrawEvents(scope, controller.signal, (event) =>
            onEventRef.current(event),
          );
          if (!controller.signal.aborted) {
            throw new Error("Draw live updates ended unexpectedly.");
          }
        } catch (error) {
          if (controller.signal.aborted) return;
          if (!loggedDisconnect) {
            console.warn(
              "EQUB draw live updates disconnected; periodic refresh remains active.",
              error,
            );
            loggedDisconnect = true;
          }
          await waitToRetry(retryDelay, controller.signal);
          retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS);
        }
      }
    };

    void connect();
    return () => {
      controller.abort();
    };
  }, [enabled, scope.cycleId, scope.tenantId, scope.workspaceId]);
}
