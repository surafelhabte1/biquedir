import assert from "node:assert/strict";
import { cycleListGroup, equbPath, readRules, ruleValue, ruleSections } from "../src/features/equb/presentation.ts";
import { equbRequest } from "../src/features/equb/request.ts";

assert.equal(equbPath("tenant/id", "participants", "workspace/id", "cycle/id"), "/workspace/tenant%2Fid/equb/participants?equb=workspace%2Fid&cycle=cycle%2Fid");
assert.equal(equbPath("tenant", "cycles", "second-workspace"), "/workspace/tenant/equb/cycles?equb=second-workspace");
assert.equal(equbPath("tenant", "cycles", "workspace", undefined, "finished"), "/workspace/tenant/equb/cycles?equb=workspace&cycleStatus=finished");
assert.equal(cycleListGroup("DRAFT"), "active");
assert.equal(cycleListGroup("READY"), "active");
assert.equal(cycleListGroup("ACTIVE"), "active");
assert.equal(cycleListGroup("COMPLETED"), "finished");
assert.equal(cycleListGroup("CANCELLED"), "finished");
assert.equal(ruleValue("frequencyCode", "WEEKLY"), "Weekly");
assert.equal(ruleValue("frequencyCode", "14"), "14", "Unknown codes must retain their authoritative value");
assert.equal(ruleValue("selectionMethod", "7"), "7");
const data = new FormData();
const numeric = ["frequencyIntervalDays", "expectedTurnCount", "durationPeriods", "memberCapacity"];
data.set("allowMultiplePositions", "true");
for (const section of ruleSections) for (const key of section.fields) data.set(key, key === "allowMultiplePositions" ? "on" : numeric.includes(key) ? "10" : key === "paymentMethods" ? " CASH, BANK " : "stored-value");
const rules = readRules(data);
assert.deepEqual(Object.keys(rules).sort(), ["allowMultiplePositions", "contributionAmount", "currency", "frequencyCode", "frequencyIntervalDays", "hospitalityContribution", "meetingDay", "meetingTime", "memberCapacity", "venue"].sort(), "New cycle setup contains cycle configuration values");
assert.equal(rules.currency, "ETB"); assert.equal(rules.allowMultiplePositions, true);
data.set("allowMultiplePositions", "false");
assert.equal(readRules(data).allowMultiplePositions, false, "An existing draft can preserve its stored multiple-position setting");
const originalFetch = globalThis.fetch;
try {
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({ saved: true }); };
  await equbRequest("/api/equb/tenants/tenant/workspaces");
  await equbRequest("/api/equb/tenants/tenant/workspaces/workspace/cycles/cycle/ready", {});
  await equbRequest("/api/equb/participants/position", { participationNo: 2 }, "PUT");
  await equbRequest("/api/equb/participants/position", undefined, "DELETE");
  assert.deepEqual(calls.map(call => call.options.method), ["GET", "POST", "PUT", "DELETE"]);
  for (const call of calls) { assert.equal(call.options.cache, "no-store"); assert.equal(call.options.credentials, "same-origin"); }
  for (const status of [401, 403, 404, 409, 500]) {
    globalThis.fetch = async () => new Response("internal database details", { status });
    await assert.rejects(equbRequest("/api/equb/records"), error => !error.message.includes("database") && !!error.message);
  }
  console.log("[PASS] EQUB context links, minimal cycle rule payloads, defaults, same-session requests and safe denial/conflict errors.");
} finally { globalThis.fetch = originalFetch; }
