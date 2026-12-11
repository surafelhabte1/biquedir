import { authClient } from "@/lib/auth/auth-client";
import { apiEndpoint } from "@/src/services/api";
import { useUserStore } from "@/src/store/auth.store";
import { fetch as expoFetch } from "expo/fetch";
import { cyclePath } from "./draw-data";
import type { DrawScope, DrawStreamEvent } from "./types";

function isDrawStreamEvent(value: unknown): value is DrawStreamEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Record<string, unknown>;
  if (typeof event.cycleId !== "string") return false;

  switch (event.kind) {
    case "countdown":
      return (
        Number.isInteger(event.round) &&
        Number.isInteger(event.countdown) &&
        Number(event.countdown) >= 1 &&
        Number(event.countdown) <= 5
      );
    case "draw-start":
    case "confirmed":
      return (
        Number.isInteger(event.round) &&
        Number.isInteger(event.positionNumber) &&
        typeof event.memberName === "string"
      );
    case "winner-dismissed":
    case "round-changed":
      return Number.isInteger(event.round);
    case "positions-changed":
      return true;
    default:
      return false;
  }
}

function parseEvent(record: string): DrawStreamEvent | undefined {
  const data = record
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n");
  if (!data) return undefined;

  const parsed: unknown = JSON.parse(data);
  return isDrawStreamEvent(parsed) ? parsed : undefined;
}

export async function streamDrawEvents(
  scope: DrawScope,
  signal: AbortSignal,
  onEvent: (event: DrawStreamEvent) => void,
) {
  const { token } = useUserStore.getState().userData;
  const cookie = await authClient.getCookie();
  const response = await expoFetch(
    `${apiEndpoint}${cyclePath(scope)}/payouts/draw-stream`,
    {
      headers: {
        Accept: "text/event-stream",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      signal,
    },
  );

  if (!response.ok) {
    throw new Error(`Draw live updates returned HTTP ${response.status}.`);
  }
  if (!response.body) {
    throw new Error("Draw live updates returned no stream.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const records = buffer.split(/\r?\n\r?\n/);
      buffer = records.pop() ?? "";
      for (const record of records) {
        const event = parseEvent(record);
        if (event?.cycleId === scope.cycleId) onEvent(event);
      }
    }
    if (!signal.aborted) {
      buffer += decoder.decode();
      const finalEvent = parseEvent(buffer);
      if (finalEvent?.cycleId === scope.cycleId) onEvent(finalEvent);
    }
  } finally {
    reader.releaseLock();
  }
}
