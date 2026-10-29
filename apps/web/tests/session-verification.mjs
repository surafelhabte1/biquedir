import assert from "node:assert/strict";
import { readSession } from "../src/lib/auth/session.ts";
const originalFetch = globalThis.fetch;
try {
  let request;
  globalThis.fetch = async (url, options) => { request = { url, options }; return Response.json(null); };
  assert.equal(await readSession("forged-cookie"), null);
  assert.equal(request.options.headers.cookie, "forged-cookie");
  assert.equal(request.options.cache, "no-store");
  const valid = { session: { id: "session", userId: "user", expiresAt: new Date(Date.now() + 60000).toISOString() }, user: { id: "user", email: "test@example.com" } };
  globalThis.fetch = async () => Response.json(valid);
  assert.deepEqual(await readSession("cookie"), valid);
  for (const invalid of [{}, { ...valid, session: { ...valid.session, userId: "other" } }, { ...valid, session: { ...valid.session, expiresAt: "2000-01-01" } }]) {
    globalThis.fetch = async () => Response.json(invalid);
    await assert.rejects(readSession("cookie"));
  }
  globalThis.fetch = async () => new Response("Unavailable", { status: 503 });
  await assert.rejects(readSession("cookie"));
  globalThis.fetch = async () => { throw new Error("Network unavailable"); };
  await assert.rejects(readSession("cookie"));
  console.log("[PASS] Session lookup forwards cookies, avoids caching and fails closed.");
} finally { globalThis.fetch = originalFetch; }
