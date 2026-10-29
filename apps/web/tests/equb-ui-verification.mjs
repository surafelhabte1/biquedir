import assert from "node:assert/strict";
import { equbPath, readRules, ruleValue, ruleSections } from "../src/features/equb/presentation.ts";
import { equbRequest } from "../src/features/equb/request.ts";

assert.equal(equbPath("tenant/id", "participants", "workspace/id", "cycle/id"), "/workspace/tenant%2Fid/equb/participants?equb=workspace%2Fid&cycle=cycle%2Fid");
assert.equal(equbPath("tenant", "cycles", "second-workspace"), "/workspace/tenant/equb/cycles?equb=second-workspace");
assert.equal(ruleValue("frequencyCode", "WEEKLY"), "Weekly");
assert.equal(ruleValue("frequencyCode", "14"), "14", "Unknown codes must retain their authoritative value");
assert.equal(ruleValue("selectionMethod", "7"), "7");
const data = new FormData();
const numeric = ["frequencyIntervalDays", "expectedTurnCount", "durationPeriods", "memberCapacity"];
for (const section of ruleSections) for (const key of section.fields) data.set(key, key === "allowMultiplePositions" ? "on" : numeric.includes(key) ? "10" : key === "paymentMethods" ? " CASH, BANK " : "stored-value");
const rules = readRules(data);
assert.deepEqual(Object.keys(rules).sort(), ["contributionAmount", "currency", "frequencyCode", "frequencyIntervalDays", "expectedTurnCount", "durationPeriods", "memberCapacity", "allowMultiplePositions", "sessionSchedule", "venue", "selectionMethod", "paymentMethods", "eligibilityRules", "missedContributionRules", "penalties", "drawOrderRules", "payoutConditions", "hospitalityContribution", "cycleCompletionRules"].sort(), "All existing rule fields must survive grouping");
assert.deepEqual(rules.paymentMethods, ["CASH", "BANK"]);
assert.equal(rules.memberCapacity, 10); assert.equal(rules.allowMultiplePositions, true);
data.delete("memberCapacity"); data.delete("allowMultiplePositions");
assert.equal(readRules(data).memberCapacity, undefined); assert.equal(readRules(data).allowMultiplePositions, false);
const originalFetch = globalThis.fetch;
try {
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({ saved: true }); };
  await equbRequest("/api/equb/tenants/tenant/workspaces");
  await equbRequest("/api/equb/tenants/tenant/workspaces/workspace/cycles/cycle/ready", {});
  assert.equal(calls[0].options.method, "GET"); assert.equal(calls[1].options.method, "POST");
  for (const call of calls) { assert.equal(call.options.cache, "no-store"); assert.equal(call.options.credentials, "same-origin"); }
  for (const status of [401, 403, 404, 409, 500]) {
    globalThis.fetch = async () => new Response("internal database details", { status });
    await assert.rejects(equbRequest("/api/equb/records"), error => !error.message.includes("database") && !!error.message);
  }
  console.log("[PASS] EQUB context links, full grouped rule payloads, unknown code preservation, same-session requests and safe denial/conflict errors.");
} finally { globalThis.fetch = originalFetch; }
