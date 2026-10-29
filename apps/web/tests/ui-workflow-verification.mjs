import assert from "node:assert/strict";
import { memberWorkflow, initialMemberWorkflow, canStartRegistration, personName } from "../src/features/edir/workflow-state.ts";
import { loadEdirPage } from "../src/features/edir/page-data.ts";
import { formErrors } from "../src/components/ui/forms.ts";
const person = { personId: "recorded-person", givenName: "Aster", fatherName: "Kebede" };
let state = memberWorkflow(initialMemberWorkflow, { type: "searchResults", candidates: [person], hasMore: true });
assert.equal(state.step, "search"); assert.equal(state.searched, true); assert.equal(state.hasMore, true);
state = memberWorkflow(state, { type: "select", person }); assert.equal(state.step, "registration"); assert.equal(state.person.personId, person.personId);
state = memberWorkflow(state, { type: "back" }); assert.equal(state.person, null); assert.equal(state.step, "search");
state = memberWorkflow(state, { type: "create" }); assert.equal(state.step, "create");
state = memberWorkflow(state, { type: "select", person }); assert.equal(state.step, "registration");
assert.equal(initialMemberWorkflow.person, null);
assert.equal(personName(person), "Aster Kebede");
assert.equal(canStartRegistration("SETUP", { register: true, findPerson: true, createPerson: true }), false);
assert.equal(canStartRegistration("ACTIVE", { register: false, findPerson: true, createPerson: true }), false);
assert.equal(canStartRegistration("ACTIVE", { register: true, findPerson: false, createPerson: false }), false);
assert.equal(canStartRegistration("ACTIVE", { register: true, findPerson: true, createPerson: false }), true);
assert.deepEqual(formErrors({ elements: [{ id: "field", validity: { valid: false }, validationMessage: "Required" }, { id: "good", validity: { valid: true } }] }), { field: "Required" });
const originalFetch = globalThis.fetch;
try {
  const actions = { readFamily: true, manageFamily: true, readWorkspaces: true, establish: true, configure: true, readMembers: true, register: true, findPerson: true, createPerson: true };
  const workspace = { workspaceId: "requested-workspace", name: "Community Edir", status: "ACTIVE", rule: null };
  const requests = [];
  globalThis.fetch = async (url, options) => { requests.push({ url, options }); return Response.json(url.includes("available-actions") ? actions : url.includes("memberships") ? { memberships: [], hasMore: false, nextCursor: null } : { workspaces: [workspace], hasMore: false }); };
  const value = await loadEdirPage("current-session", "requested/tenant", workspace.workspaceId, "requested/cursor");
  assert.equal(value.workspace.workspaceId, workspace.workspaceId); assert.equal(value.members.memberships.length, 0);
  globalThis.fetch = async (url) => Response.json(url.includes("available-actions") ? { ...actions, establish: false } : url.includes("memberships") ? { memberships: [], hasMore: false, nextCursor: null } : { workspaces: [workspace], hasMore: false });
  const full = await loadEdirPage("current-session", "tenant");
  assert.equal(full.actions.establish, false); assert.equal(full.workspace.workspaceId, workspace.workspaceId); assert.equal(full.actions.readMembers, true);
  assert(requests.at(-1).url.endsWith("?limit=20&after=requested%2Fcursor"));
  for (const request of requests) { assert.equal(request.options.cache, "no-store"); assert.deepEqual(request.options.headers, { cookie: "current-session" }); }
  globalThis.fetch = async () => Response.json({ ...actions, readWorkspaces: false, establish: false });
  const denied = await loadEdirPage("entry-only", "tenant"); assert.equal(denied.workspace, null); assert.equal(denied.actions.establish, false); assert(denied.message);
  globalThis.fetch = async () => { throw new Error("private error"); };
  const unavailable = await loadEdirPage("session", "tenant"); assert.equal(unavailable.actions.register, false); assert(!unavailable.message.includes("private"));
  console.log("[PASS] Contextual search/create/registration transitions, setup/action visibility, inline validation, bounded reads, current-session forwarding and safe failure states.");
} finally { globalThis.fetch = originalFetch; }
