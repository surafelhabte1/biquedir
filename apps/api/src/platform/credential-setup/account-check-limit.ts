import { HttpException, HttpStatus } from "@nestjs/common";

// Limits the "does this phone already have an account?" check, which needs no SMS code
// and so could be used to test many numbers. In-memory, per API process.
//   - 10 checks per minute per client (the browser's address, passed on by the web server)
//   - 300 checks per minute per caller address overall, so changing the forwarded address
//     does not get around the limit
const WINDOW_MS = 60_000;
const PER_CLIENT = 10;
const PER_CALLER = 300;
const hits = new Map<string, number[]>();

function take(key: string, limit: number, now: number) {
  const recent = (hits.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}

export function limitAccountCheck(callerAddress: string, clientAddress: string | undefined) {
  const now = Date.now();
  if (hits.size > 10_000) {
    for (const [key, times] of hits) if (!times.some((at) => now - at < WINDOW_MS)) hits.delete(key);
  }
  const caller = `caller:${callerAddress}`;
  const client = `client:${callerAddress}|${clientAddress ?? ""}`;
  if (!take(caller, PER_CALLER, now) || !take(client, PER_CLIENT, now)) {
    throw new HttpException("Too many checks. Wait a minute and try again.", HttpStatus.TOO_MANY_REQUESTS);
  }
}
