import assert from "node:assert/strict";
import { automaticDestination, hasContextChoice, destinationSwitchLabel, readWorkspaceResolution, readTenantContext, readPlatformContext } from "../src/lib/workspace.ts";
import { installHistoryRefresh } from "../src/lib/history-refresh.ts";
const originalFetch = globalThis.fetch;
try {
  const tenant = { tenantId: "tenant", name: "Organization", products: ["EDIR"] };
  assert.equal(hasContextChoice({ tenants: [tenant], platformAvailable: false }), false);
  assert.equal(hasContextChoice({ tenants: [], platformAvailable: true }), false);
  assert.equal(hasContextChoice({ tenants: [{ ...tenant, products: ["EDIR", "EQUB"] }], platformAvailable: false }), true);
  assert.equal(hasContextChoice({ tenants: [tenant, { ...tenant, tenantId: "other" }], platformAvailable: false }), true);
  assert.equal(hasContextChoice({ tenants: [tenant], platformAvailable: true }), true);
  assert.equal(destinationSwitchLabel({ tenants: [{ ...tenant, products: ["EDIR", "EQUB"] }], platformAvailable: false }), "Switch product");
  assert.equal(destinationSwitchLabel({ tenants: [tenant, { ...tenant, tenantId: "other" }], platformAvailable: false }), "Switch organization");
  assert.equal(destinationSwitchLabel({ tenants: [tenant, { ...tenant, tenantId: "other", products: ["EQUB"] }], platformAvailable: false }), "Switch organization or product");
  assert.equal(destinationSwitchLabel({ tenants: [tenant], platformAvailable: true }), "Switch destination");
  const target = new EventTarget();
  let reloads = 0;
  target.location = { reload() { reloads++; } };
  const root = { style: { visibility: "" } };
  const cleanup = installHistoryRefresh(target, root);
  target.dispatchEvent(new Event("pagehide"));
  assert.equal(root.style.visibility, "hidden");
  const restored = new Event("pageshow");
  Object.defineProperty(restored, "persisted", { value: true });
  target.dispatchEvent(restored);
  assert.equal(reloads, 1);
  assert.equal(root.style.visibility, "hidden");
  cleanup();
  target.dispatchEvent(restored);
  assert.equal(reloads, 1);
  assert.equal(root.style.visibility, "");
  for (const product of ["EDIR", "EQUB"]) {
    assert.equal(automaticDestination({ state: "SINGLE_TENANT_SINGLE_PRODUCT", tenants: [{ ...tenant, products: [product] }], platformAvailable: false }), `/workspace/tenant/${product.toLowerCase()}`);
  }
  assert.equal(automaticDestination({ state: "PLATFORM_ONLY", tenants: [], platformAvailable: true }), "/platform");
  for (const state of ["NO_ACCESS", "SINGLE_TENANT_MULTIPLE_PRODUCTS", "MULTIPLE_TENANTS", "MIXED_PLATFORM_AND_TENANT"]) {
    assert.equal(automaticDestination({ state, tenants: [tenant], platformAvailable: true }), null);
  }
  let requests = [];
  globalThis.fetch = async (url, options) => { requests.push({ url, options }); return Response.json({}); };
  await readWorkspaceResolution("session-cookie");
  await readTenantContext("session-cookie", "untrusted/id", "EDIR");
  await readTenantContext("session-cookie", "untrusted/id", "EDIR");
  await readPlatformContext("session-cookie");
  assert.equal(requests.length, 4);
  assert(requests[0].url.endsWith("/api/platform/workspace-resolution"));
  assert(requests[1].url.endsWith("/api/platform/context/tenant/untrusted%2Fid/EDIR"));
  for (const request of requests) {
    assert.equal(request.options.cache, "no-store");
    assert.deepEqual(request.options.headers, { cookie: "session-cookie" });
  }
  for (const [status, kind] of [[401, "unauthenticated"], [403, "denied"], [400, "denied"]]) {
    globalThis.fetch = async () => new Response(null, { status });
    assert.deepEqual(await readPlatformContext("cookie"), { kind });
  }
  globalThis.fetch = async () => new Response(null, { status: 500 });
  await assert.rejects(readWorkspaceResolution("cookie"));
  globalThis.fetch = async () => { throw new Error("Network unavailable"); };
  await assert.rejects(readTenantContext("cookie", "tenant", "EDIR"));
  console.log("[PASS] Navigation states, session forwarding, fresh selected-context calls, no-store and failure distinctions.");
} finally { globalThis.fetch = originalFetch; }
