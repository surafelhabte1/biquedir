import assert from "node:assert/strict";
import { requestEdir } from "../src/lib/edir.ts";
const originalFetch = globalThis.fetch;
try {
  const operations = [
    ["bylaws", "/api/edir/tenants/request%2Ftenant/workspaces/request%2Fworkspace/bylaws?limit=20&before=2", "GET", { before: "2" }],
    ["bylawDetail", "/api/edir/tenants/request%2Ftenant/workspaces/request%2Fworkspace/bylaws/bylaw%2Fid", "GET", { bylawVersionId: "bylaw/id" }],
    ["bylawCreate", "/api/edir/tenants/request%2Ftenant/workspaces/request%2Fworkspace/bylaws", "POST", { body: { title: "Governance", body: "Text" } }],
    ["bylawDraft", "/api/edir/tenants/request%2Ftenant/workspaces/request%2Fworkspace/bylaws/bylaw%2Fid/draft", "POST", { bylawVersionId: "bylaw/id", body: { title: "Governance", body: "Text", revision: 1 } }],
    ["bylawAdopt", "/api/edir/tenants/request%2Ftenant/workspaces/request%2Fworkspace/bylaws/bylaw%2Fid/adopt", "POST", { bylawVersionId: "bylaw/id", body: { revision: 1, adoptionDate: "2026-10-06", effectiveFrom: "2026-10-06" } }],
    ["establish", "/api/edir/tenants/request%2Ftenant/workspaces", "POST", { name: "Community Edir" }],
    ["configure", "/api/edir/tenants/request%2Ftenant/workspaces/request%2Fworkspace/rules", "POST", { effectiveDate: "2026-10-06" }],
    ["members", "/api/edir/tenants/request%2Ftenant/workspaces/request%2Fworkspace/memberships?limit=20", "GET", undefined],
    ["lookup", "/api/platform/tenants/request%2Ftenant/persons/lookup?workspaceId=request%2Fworkspace", "POST", { name: "Person" }],
    ["person", "/api/platform/tenants/request%2Ftenant/persons?workspaceId=request%2Fworkspace", "POST", { givenName: "Person" }],
    ["register", "/api/edir/tenants/request%2Ftenant/workspaces/request%2Fworkspace/memberships", "POST", { personId: "requested-person", joinDate: "2026-10-06" }],
    ["family", "/api/edir/tenants/request%2Ftenant/workspaces/request%2Fworkspace/memberships/member%2Fid/family?limit=20&after=next%2Fid", "GET", { membershipId: "member/id", after: "next/id" }],
    ["familyDetail", "/api/edir/tenants/request%2Ftenant/workspaces/request%2Fworkspace/memberships/member%2Fid/family/relation%2Fid", "GET", { membershipId: "member/id", relationshipId: "relation/id" }],
    ["familyCreate", "/api/edir/tenants/request%2Ftenant/workspaces/request%2Fworkspace/memberships/member%2Fid/family", "POST", { membershipId: "member/id", body: { relatedPersonId: "person", relationshipType: "SPOUSE", effectiveFrom: "2026-10-06" } }],
    ["familyEnd", "/api/edir/tenants/request%2Ftenant/workspaces/request%2Fworkspace/memberships/member%2Fid/family/relation%2Fid/end", "POST", { membershipId: "member/id", relationshipId: "relation/id", body: { effectiveTo: "2026-10-06" } }],
  ];
  for (const [operation, path, method, input] of operations) {
    const requests = [];
    globalThis.fetch = async (url, options) => { requests.push({ url, options }); return Response.json({ serverResult: true }); };
    assert.deepEqual(await requestEdir("current-session", "request/tenant", operation, "request/workspace", input), { ok: true, value: { serverResult: true } });
    assert.equal(requests.length, 2);
    assert(requests[0].url.endsWith("/api/platform/context/tenant/request%2Ftenant/EDIR"));
    assert(requests[1].url.endsWith(path)); assert.equal(requests[1].options.method, method);
    assert.equal(requests[1].options.body, method === "POST" ? JSON.stringify(operation.startsWith("bylaw") || operation === "familyCreate" || operation === "familyEnd" ? input.body : input) : undefined);
    for (const request of requests) { assert.equal(request.options.cache, "no-store"); assert.equal(request.options.headers.cookie, "current-session"); }
  }
  for (const status of [401, 403]) {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return new Response(null, { status }); };
    assert.equal((await requestEdir("signed-out-or-denied", "tenant", "register", "workspace", {})).ok, false); assert.equal(calls, 1);
  }
  for (const status of [400, 401, 403, 404, 409, 500]) {
    let calls = 0;
    globalThis.fetch = async () => ++calls === 1 ? Response.json({}) : new Response("sensitive internal details", { status });
    const result = await requestEdir("session", "tenant", "register", "workspace", {});
    assert.equal(result.ok, false); assert(!result.message.includes("sensitive"));
  }
  globalThis.fetch = async () => { throw new Error("private infrastructure details"); };
  let capacityCalls = 0;
  globalThis.fetch = async () => ++capacityCalls === 1 ? Response.json({}) : new Response("sensitive internal details", { status: 409 });
  const full = await requestEdir("session", "tenant", "establish", "", {});
  assert.equal(full.ok, false); assert(full.message.includes("capacity is full")); assert(!full.message.includes("sensitive"));
  globalThis.fetch = async () => { throw new Error("private infrastructure details"); };
  assert.equal((await requestEdir("session", "tenant", "establish", "", {})).ok, false);
  console.log("[PASS] EDIR workflow requests reauthorize context, forward current sessions, use no-store, consume Person endpoints and fail closed with generic feedback.");
} finally { globalThis.fetch = originalFetch; }
