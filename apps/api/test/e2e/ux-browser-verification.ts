import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { createServer } from "node:net";
import { auth } from "@biquedir/auth";
import { disconnectDatabase, withTenantTransaction } from "@biquedir/database";
import { createWorkspaceFixtures } from "../../../../packages/database/test/workspace-resolution-fixtures.ts";

/** Local Edge/CDP smoke check. No browser framework, dependency, or runtime hook. */
let checkpoint = "local browser startup";
let failureReason = "";
const browserErrors: string[] = [];
async function main() {
  const web = process.env.BIQUEDIR_UX_WEB_ORIGIN ?? "http://localhost:3101";
  for (const value of [web, process.env.DATABASE_URL, process.env.DIRECT_URL])
    if (
      !value ||
      !["localhost", "127.0.0.1", "[::1]"].includes(new URL(value).hostname)
    )
      throw new Error("Local UI verification only.");
  const fixture = await createWorkspaceFixtures(),
    authIds: string[] = [],
    tenants: string[] = [];
  const profile = await mkdtemp(join(tmpdir(), "biquedir-ux-profile-"));
  const review = await mkdtemp(join(tmpdir(), "biquedir-ux-review-"));
  const portProbe = createServer();
  await new Promise<void>((r) => portProbe.listen(0, "127.0.0.1", r));
  const port = (portProbe.address() as { port: number }).port;
  await new Promise<void>((r) => portProbe.close(() => r()));
  const browser = spawn(
    process.env.BIQUEDIR_BROWSER_PATH ?? "chromium",
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "about:blank",
    ],
    { stdio: "ignore", windowsHide: true },
  );
  let socket: WebSocket | undefined;
  let failureScreenshot: (() => Promise<void>) | undefined;
  const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  try {
    async function identity(label: string) {
      const email = `ux-${label}-${randomUUID()}@example.test`,
        password = `Local-${randomUUID()}!`;
      const value = await auth.api.signUpEmail({
        body: { email, password, name: "Local UX verification" },
      });
      authIds.push(value.user.id);
      return { email, password, id: value.user.id };
    }
    const administrator = await identity("administrator"),
      entry = await identity("entry");
    const actor = await fixture.user(administrator.id),
      entryActor = await fixture.user(entry.id);
    const tenant = await fixture.tenant(),
      otherTenant = await fixture.tenant();
    tenants.push(tenant, otherTenant);
    const access = await fixture.access(actor, tenant),
      entryAccess = await fixture.access(entryActor, tenant);
    await fixture.entitlement(tenant, "EDIR");
    // Enterprise fixture explicitly permits the second workspace in this check.
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant_product_access SET edir_workspace_capacity=2 WHERE tenant_id=$1 AND product_code='EDIR'",
        [tenant],
      );
    });
    await fixture.grant(
      entryActor,
      "EDIR_WORKSPACE_ACCESS",
      tenant,
      entryAccess,
    );
    for (const permission of [
      "EDIR_WORKSPACE_ACCESS",
      "EDIR_WORKSPACE_READ",
      "EDIR_WORKSPACE_CREATE",
      "EDIR_RULES_CONFIGURE",
      "EDIR_MEMBERSHIP_READ",
      "EDIR_MEMBERSHIP_CREATE",
      "EDIR_FAMILY_READ",
      "EDIR_FAMILY_MANAGE",
      "EDIR_BYLAW_READ",
      "EDIR_BYLAW_MANAGE",
      "PERSON_READ",
      "PERSON_CREATE",
    ]) {
      const grant = await fixture.grant(actor, permission, tenant, access);
      if (permission.startsWith("PERSON"))
        await fixture.scope(tenant, async () => {
          await fixture.admin.query(
            "UPDATE platform.role SET domain_scope='SHARED' WHERE role_id=$1",
            [grant.role],
          );
          await fixture.admin.query(
            "UPDATE platform.role_assignment SET domain_scope='SHARED' WHERE role_id=$1",
            [grant.role],
          );
        });
    }
    let target: { webSocketDebuggerUrl: string } | undefined;
    for (let attempt = 0; attempt < 80; attempt++) {
      try {
        const response = await fetch(
          `http://127.0.0.1:${port}/json/new?about:blank`,
          { method: "PUT" },
        );
        target = (await response.json()) as typeof target;
        if (target?.webSocketDebuggerUrl) break;
      } catch {
        /* browser startup */
      }
      await delay(250);
    }
    if (!target) throw new Error("Local Edge startup failed.");
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((r, reject) => {
      socket!.addEventListener("open", () => r(), { once: true });
      socket!.addEventListener(
        "error",
        () => reject(new Error("Browser connection failed.")),
        { once: true },
      );
    });
    let sequence = 0;
    const pending = new Map<
      number,
      { resolve: (value: any) => void; reject: (error: Error) => void }
    >();
    socket.addEventListener("message", (event) => {
      const value = JSON.parse(String(event.data));
      if (value.method === "Runtime.exceptionThrown")
        browserErrors.push(
          String(
            value.params.exceptionDetails.exception?.description ??
              value.params.exceptionDetails.text,
          ).split("\n")[0],
        );
      if (!value.id) return;
      const call = pending.get(value.id);
      pending.delete(value.id);
      if (value.error) call?.reject(new Error("Browser command failed."));
      else call?.resolve(value.result);
    });
    function command(
      method: string,
      params: Record<string, unknown> = {},
    ): Promise<any> {
      const id = ++sequence;
      return new Promise((resolveResult, reject) => {
        pending.set(id, { resolve: resolveResult, reject });
        socket!.send(JSON.stringify({ id, method, params }));
      });
    }
    async function evaluate(expression: string) {
      const value = await command("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (value.exceptionDetails)
        throw new Error("Browser interaction failed.");
      return value.result.value;
    }
    async function until(expression: string, message: string) {
      for (let i = 0; i < 100; i++) {
        if (await evaluate(expression)) return;
        await delay(150);
      }
      failureReason = message;
      throw new Error(message);
    }
    async function navigate(path: string) {
      const previousDocument = await evaluate("performance.timeOrigin");
      await command("Page.navigate", { url: `${web}${path}` });
      await until(
        `performance.timeOrigin !== ${previousDocument} && document.readyState === 'complete'`,
        "Page load failed.",
      );
    }
    async function click(text: string, scope = "document") {
      const expression = `Array.from((${scope})?.querySelectorAll('button') ?? []).find(b => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled)`;
      await until(`!!(${expression})`, `Missing action: ${text}`);
      await until(
        `Object.keys(${expression}).some(k => k.startsWith('__reactProps'))`,
        `Action is not hydrated: ${text}`,
      );
      const bounds = await evaluate(
        `(() => { const b = ${expression}; b.scrollIntoView({block:'center'}); const r=b.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`,
      );
      await command("Input.dispatchMouseEvent", {
        type: "mousePressed",
        ...bounds,
        button: "left",
        clickCount: 1,
      });
      await command("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        ...bounds,
        button: "left",
        clickCount: 1,
      });
    }
    async function fill(id: string, value: string) {
      await evaluate(
        `(() => { const f=document.getElementById(${JSON.stringify(id)}); f.value=${JSON.stringify(value)}; f.dispatchEvent(new Event('input',{bubbles:true})); })()`,
      );
    }
    async function screenshot(name: string) {
      const result = await command("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
      });
      await writeFile(
        join(review, `${name}.png`),
        Buffer.from(result.data, "base64"),
      );
    }
    failureScreenshot = () => screenshot("failed");
    async function login(identity: { email: string; password: string }) {
      await navigate("/login");
      await until(
        "document.querySelector('#email') !== null",
        "Login page unavailable.",
      );
      // Real browser request through the same-origin Better Auth boundary.
      assert.equal(
        await evaluate(
          `(async () => { const r=await fetch('/api/auth/sign-in/email',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(${JSON.stringify({ email: identity.email, password: identity.password })})}); return r.status; })()`,
        ),
        200,
      );
    }
    await command("Page.enable");
    await command("Network.enable");
    await command("Runtime.enable");
    await command("Emulation.setDeviceMetricsOverride", {
      width: 1365,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    checkpoint = "administrator sign-in";
    await login(administrator);
    const path = `/workspace/${tenant}/edir`;
    checkpoint = "empty/setup overview";
    await navigate(path);
    await until(
      "document.body.textContent.includes('Your Edir starts here')",
      "Empty overview unavailable.",
    );
    await screenshot("01-empty-desktop");
    await click("Establish Edir");
    await until(
      "!!document.querySelector('dialog[open]')",
      "Establishment dialog did not open.",
    );
    await command("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await command("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await until(
      "!document.querySelector('dialog')",
      "Escape did not close dialog.",
    );
    assert.equal(
      await evaluate("document.activeElement.textContent.trim()"),
      "Establish Edir",
    );
    await click("Establish Edir");
    await fill("edir-name", "Hibret Community Edir");
    await click("Establish Edir", "document.querySelector('dialog')");
    await until(
      "document.body.textContent.includes('Registration settings') && !document.querySelector('dialog')",
      "SETUP workflow unavailable.",
    );
    await screenshot("02-setup-desktop");
    await click("Save & activate Edir");
    await until(
      "document.body.textContent.includes('Current members')",
      "Active overview unavailable.",
    );
    await screenshot("03-active-desktop");
    checkpoint = "Person search/create/registration";
    await click("Add member");
    await fill("person-search", "Aster");
    await click("Search", "document.querySelector('dialog')");
    await until(
      "document.body.textContent.includes('No matching people')",
      "Empty person search unavailable.",
    );
    await click("Create new person", "document.querySelector('dialog')");
    await fill("person-givenName", "Aster");
    await fill("person-fatherName", "Kebede");
    await fill("person-grandfatherName", "Tadesse");
    await screenshot("04-person-desktop");
    await command("Network.emulateNetworkConditions", {
      offline: false,
      latency: 500,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    await click("Create & continue", "document.querySelector('dialog')");
    await until(
      "document.querySelector('dialog')?.getAttribute('aria-busy') === 'true'",
      "Action did not become busy.",
    );
    assert(
      await evaluate(
        "Array.from(document.querySelector('dialog').querySelectorAll('button,input')).every(c => c.disabled)",
      ),
    );
    await until(
      "!!document.querySelector('#joining-date')",
      "Person creation did not transition to registration.",
    );
    await command("Network.emulateNetworkConditions", {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
    assert.equal(
      await evaluate(
        "document.querySelector('input[name=memberNumber]') !== null",
      ),
      false,
    );
    assert.equal(
      await evaluate(
        "Array.from(document.querySelector('dialog').querySelectorAll('button')).some(b => b.textContent.trim()==='Cancel')",
      ),
      false,
    );
    await screenshot("05-registration-desktop");
    await click("Add member", "document.querySelector('dialog')");
    await until(
      "!document.querySelector('dialog') && document.body.textContent.includes('Aster Kebede')",
      "Member did not appear after registration.",
    );
    const workspace = await withTenantTransaction(tenant, (tx) =>
      tx.edirWorkspace.findFirstOrThrow(),
    );
    await until(
      "document.body.textContent.includes('Assigned member number: 1.')",
      "Assigned number was not shown after registration.",
    );
    checkpoint = "members collection/details";
    await navigate(`${path}/members?edir=${workspace.edirWorkspaceId}`);
    await until(
      "document.querySelectorAll('tbody tr').length === 1",
      "Members collection unavailable.",
    );
    await screenshot("06-members-desktop");
    await click("View");
    await until(
      "document.querySelector('dialog')?.textContent.includes('Member number')",
      "Membership retrieval unavailable.",
    );
    assert.equal(
      await evaluate(
        "Array.from(document.querySelector('dialog').querySelectorAll('dt')).find(e=>e.textContent==='Member number')?.nextElementSibling.textContent",
      ),
      "1",
    );
    await click("Close", "document.querySelector('dialog')");
    await click("Add member");
    await fill("person-search", "Aster");
    await click("Search", "document.querySelector('dialog')");
    await until(
      "!!document.querySelector('.ui-candidates')",
      "Person candidates unavailable.",
    );
    await click("Select", "document.querySelector('dialog')");
    await click("Add member", "document.querySelector('dialog')");
    await until(
      "document.querySelector('dialog [role=alert]')?.textContent.includes('already have a membership')",
      "Duplicate membership feedback unavailable.",
    );
    await screenshot("07-duplicate-desktop");
    await click("Close", "document.querySelector('dialog')");
    await click("Add member");
    await click("Create new person", "document.querySelector('dialog')");
    await fill("person-givenName", "Second Person");
    await click("Create & continue", "document.querySelector('dialog')");
    await until(
      "!!document.querySelector('#joining-date')",
      "Second person did not transition.",
    );
    // Controlled local state change exercises failure without client number control.
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE edir.workspace SET status='SETUP' WHERE edir_workspace_id=$1",
        [workspace.edirWorkspaceId],
      );
    });
    await click("Add member", "document.querySelector('dialog')");
    await until(
      "document.querySelector('dialog [role=alert]') !== null",
      "Registration failure feedback unavailable.",
    );
    assert.equal(
      await withTenantTransaction(tenant, (tx) => tx.platformPerson.count()),
      2,
    );
    assert.equal(
      await withTenantTransaction(tenant, (tx) => tx.edirMembership.count()),
      1,
    );
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE edir.workspace SET status='ACTIVE' WHERE edir_workspace_id=$1",
        [workspace.edirWorkspaceId],
      );
    });
    await click("Add member", "document.querySelector('dialog')");
    await until(
      "!document.querySelector('dialog') && document.querySelectorAll('tbody tr').length === 2 && document.body.textContent.includes('Assigned member number: 2.')",
      "Retry registration did not preserve created person and assigned number.",
    );
    checkpoint = "E04 family register";
    const memberRow =
      "Array.from(document.querySelectorAll('tbody tr')).find(r=>r.textContent.includes('Aster'))";
    const familyScope = "document.querySelector('section[aria-label=Family]')";
    await click("View", memberRow);
    await until(
      "document.body.textContent.includes('No family relationships recorded')",
      "Family empty state unavailable.",
    );
    await click("Add relationship", familyScope);
    await fill("person-search", "Second");
    await click("Search", "document.querySelector('dialog')");
    await until(
      "!!document.querySelector('.ui-candidates')",
      "Related Person search unavailable.",
    );
    await click("Select", "document.querySelector('dialog')");
    await fill("family-from", "2020-01-01");
    await click("Save relationship", familyScope);
    await until(
      "document.querySelector('section[aria-label=Family] tbody')?.textContent.includes('Second Person')",
      "Relationship not recorded.",
    );
    assert.equal(
      await withTenantTransaction(tenant, (tx) => tx.edirMembership.count()),
      2,
    );
    await click("Close", "document.querySelector('dialog')");
    await navigate(`${path}/members?edir=${workspace.edirWorkspaceId}`);
    await click("View", memberRow);
    await until(
      "document.querySelector('section[aria-label=Family] tbody')?.textContent.includes('Second Person')",
      "Family did not persist after reload.",
    );
    await click("View relationship", familyScope);
    await until(
      "document.querySelector('dialog')?.textContent.includes('Established:')",
      "Family history unavailable.",
    );
    await screenshot("12-family-desktop");
    await click("End relationship", familyScope);
    await fill("family-to", "2020-12-31");
    await click("Confirm end relationship", familyScope);
    await until(
      "document.querySelector('section[aria-label=Family] tbody')?.textContent.includes('Ended')",
      "Ended relation did not remain visible.",
    );
    await click("View relationship", familyScope);
    await until(
      "document.querySelector('dialog')?.textContent.includes('Ended:')",
      "Ending history unavailable.",
    );
    assert.equal(
      await evaluate(
        "Array.from(document.querySelector('dialog').querySelectorAll('button')).some(b=>b.textContent==='End relationship')",
      ),
      false,
    );
    await click("Back to family", familyScope);
    await click("Add relationship", familyScope);
    await click("Create new person", familyScope);
    await fill("person-givenName", "Related Child");
    await click("Create & continue", familyScope);
    await until(
      "!!document.querySelector('#family-type')",
      "P06 Person did not transition to family registration.",
    );
    await fill("family-type", "CHILD");
    await fill("family-from", "2021-01-01");
    await click("Save relationship", familyScope);
    await until(
      "document.querySelector('section[aria-label=Family] tbody')?.textContent.includes('Related Child')",
      "New Person relationship unavailable.",
    );
    assert.equal(
      await withTenantTransaction(tenant, (tx) => tx.platformPerson.count()),
      3,
    );
    assert.equal(
      await withTenantTransaction(tenant, (tx) => tx.edirMembership.count()),
      2,
    );
    await command("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    assert(
      await evaluate(
        "document.documentElement.scrollWidth <= window.innerWidth && document.querySelector('dialog').getBoundingClientRect().width <= window.innerWidth",
      ),
    );
    await screenshot("13-family-mobile");
    await click("Close", "document.querySelector('dialog')");
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='INACTIVE' WHERE role_id IN (SELECT ra.role_id FROM platform.role_assignment ra JOIN platform.role_permission rp USING(role_id) JOIN platform.permission p USING(permission_id) WHERE ra.user_id=$1 AND p.permission_code='EDIR_FAMILY_MANAGE')",
        [actor],
      );
    });
    await navigate(`${path}/members?edir=${workspace.edirWorkspaceId}`);
    await click("View", memberRow);
    await until(
      "document.querySelector('section[aria-label=Family] tbody') !== null",
      "Family read lost with management denial.",
    );
    assert.equal(
      await evaluate(
        "Array.from(document.querySelector('dialog').querySelectorAll('button')).some(b=>b.textContent==='Add relationship')",
      ),
      false,
    );
    await click("Close", "document.querySelector('dialog')");
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='INACTIVE' WHERE role_id IN (SELECT ra.role_id FROM platform.role_assignment ra JOIN platform.role_permission rp USING(role_id) JOIN platform.permission p USING(permission_id) WHERE ra.user_id=$1 AND p.permission_code='EDIR_FAMILY_READ')",
        [actor],
      );
    });
    await navigate(`${path}/members?edir=${workspace.edirWorkspaceId}`);
    await click("View", memberRow);
    await until(
      "document.querySelector('dialog')?.textContent.includes('Family read access is required')",
      "Family read denial unavailable.",
    );
    await click("Close", "document.querySelector('dialog')");
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='ACTIVE' WHERE role_id IN (SELECT ra.role_id FROM platform.role_assignment ra JOIN platform.role_permission rp USING(role_id) JOIN platform.permission p USING(permission_id) WHERE ra.user_id=$1 AND p.permission_code IN ('EDIR_FAMILY_READ','EDIR_FAMILY_MANAGE'))",
        [actor],
      );
    });
    checkpoint = "responsive dialog/focus";
    await command("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    assert(
      await evaluate(
        "document.documentElement.scrollWidth <= window.innerWidth",
      ),
    );
    await screenshot("08-members-mobile");
    await click("Add member");
    await screenshot("09-dialog-mobile");
    assert(
      await evaluate(
        "document.querySelector('dialog').getBoundingClientRect().width <= window.innerWidth",
      ),
    );
    await command("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Tab",
      code: "Tab",
      windowsVirtualKeyCode: 9,
    });
    assert(
      await evaluate(
        "document.querySelector('dialog').contains(document.activeElement)",
      ),
    );
    await click("Close", "document.querySelector('dialog')");
    await command("Emulation.setDeviceMetricsOverride", {
      width: 1365,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    checkpoint = "workspace switching and request errors";
    await click("New Edir");
    await fill("edir-name", "Second Community Edir");
    await click("Establish Edir", "document.querySelector('dialog')");
    await until(
      "document.body.textContent.includes('Registration settings') && !document.querySelector('dialog')",
      "Second workspace setup unavailable.",
    );
    assert.equal(
      await evaluate("document.querySelectorAll('tbody tr').length"),
      0,
    );
    await evaluate(
      `(() => { const select=document.getElementById('edir-workspace'); select.value=${JSON.stringify(workspace.edirWorkspaceId)}; select.dispatchEvent(new Event('change',{bubbles:true})); })()`,
    );
    await until(
      "document.body.textContent.includes('Current members') && document.querySelectorAll('tbody tr').length === 2",
      "Workspace switching failed.",
    );
    await click("Add member");
    await fill("person-search", "Aster");
    await command("Network.setBlockedURLs", { urls: [`${web}/workspace/*`] });
    await click("Search", "document.querySelector('dialog')");
    await until(
      "document.querySelector('dialog [role=alert]') !== null",
      "Request failure feedback unavailable.",
    );
    await screenshot("11-request-error-desktop");
    await command("Network.setBlockedURLs", { urls: [] });
    await click("Close", "document.querySelector('dialog')");
    checkpoint = "E02 human bylaws";
    const bylawPath = `${path}/rules-and-bylaws?edir=${workspace.edirWorkspaceId}`;
    await navigate(bylawPath);
    await until(
      "document.body.textContent.includes('No Rules & Bylaws recorded yet')",
      "Bylaw empty state unavailable.",
    );
    assert(
      await evaluate(
        "document.body.textContent.includes('not yet been recorded in BIQUEDIR') && document.body.textContent.includes('Registration settings')",
      ),
    );
    await screenshot("14-bylaw-empty-desktop");
    await click("New bylaw version");
    await fill("bylaw-title", "Hibret governing bylaws");
    await fill(
      "bylaw-body",
      "Purpose and governance\nThe organization preserves its own adopted rules.",
    );
    await click("Save draft");
    await until(
      "document.querySelector('tbody')?.textContent.includes('Hibret governing bylaws')",
      "Bylaw draft unavailable.",
    );
    await click("View version");
    await until(
      "document.body.textContent.includes('Purpose and governance')",
      "Draft content unavailable.",
    );
    await click("Edit draft");
    await fill(
      "bylaw-body",
      "Purpose and governance\nThe organization preserves its own adopted rules.\nClarified draft text.",
    );
    await click("Save draft");
    await until(
      "document.querySelector('tbody')?.textContent.includes('Hibret governing bylaws')",
      "Edited draft unavailable.",
    );
    await click("View version");
    await until(
      "document.body.textContent.includes('Clarified draft text.')",
      "Edited text did not persist.",
    );
    await click("Adopt & make effective");
    await fill("bylaw-adoption", "2020-01-01");
    await fill("bylaw-effective", "2020-01-02");
    await click("Confirm adoption");
    await until(
      "document.body.textContent.includes('Currently effective')",
      "Adopted bylaw unavailable.",
    );
    await navigate(bylawPath);
    await until(
      "document.body.textContent.includes('Currently effective')",
      "Adoption did not persist after reload.",
    );
    await screenshot("15-bylaw-effective-desktop");
    checkpoint = "E02 adopted content and amendment";
    await click("Read current bylaws");
    await until(
      "document.body.textContent.includes('Clarified draft text.')",
      "Adopted content unavailable.",
    );
    assert.equal(
      await evaluate(
        "Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Edit draft')",
      ),
      false,
    );
    await click("Back to versions");
    await until(
      "!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='New bylaw version'&&!b.disabled)",
      "Amendment creation unavailable.",
    );
    await click("New bylaw version");
    await fill("bylaw-title", "Hibret amended bylaws");
    await fill(
      "bylaw-body",
      "Amended governing text\nThis version does not rewrite earlier governance.",
    );
    await click("Save draft");
    const amendedRow =
      "Array.from(document.querySelectorAll('tbody tr')).find(r=>r.textContent.includes('Hibret amended bylaws'))";
    await until(`!!(${amendedRow})`, "Amendment draft unavailable.");
    await click("View version", amendedRow);
    await until(
      "document.body.textContent.includes('Amended governing text')",
      "Amendment text unavailable.",
    );
    await click("Adopt & make effective");
    await click("Confirm adoption");
    await until(
      "document.querySelector('tbody')?.textContent.includes('Superseded')",
      "Superseded version not preserved.",
    );
    const oldRow =
      "Array.from(document.querySelectorAll('tbody tr')).find(r=>r.textContent.includes('Hibret governing bylaws'))";
    checkpoint = "E02 preserved bylaw history";
    await click("View version", oldRow);
    await until(
      "document.body.textContent.includes('Clarified draft text.') && document.body.textContent.includes('SUPERSEDED')",
      "Historical bylaw text/history unavailable.",
    );
    await screenshot("16-bylaw-history-desktop");
    await command("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    assert(
      await evaluate(
        "document.documentElement.scrollWidth <= window.innerWidth",
      ),
    );
    await screenshot("17-bylaw-history-mobile");
    await click("Back to versions");
    await until(
      "document.querySelector('tbody') !== null",
      "Mobile bylaw collection unavailable.",
    );
    assert(
      await evaluate(
        "document.documentElement.scrollWidth <= window.innerWidth",
      ),
    );
    async function bylawRole(permission: string, status: string) {
      await fixture.scope(tenant, async () => {
        await fixture.admin.query(
          "UPDATE platform.role SET status=$3 WHERE role_id IN (SELECT ra.role_id FROM platform.role_assignment ra JOIN platform.role_permission rp USING(role_id) JOIN platform.permission p USING(permission_id) WHERE ra.user_id=$1 AND p.permission_code=$2)",
          [actor, permission, status],
        );
      });
    }
    await bylawRole("EDIR_BYLAW_MANAGE", "INACTIVE");
    await navigate(bylawPath);
    await until(
      "document.body.textContent.includes('Currently effective')",
      "Read access lost with bylaw management denial.",
    );
    assert.equal(
      await evaluate(
        "Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='New bylaw version')",
      ),
      false,
    );
    await bylawRole("EDIR_BYLAW_READ", "INACTIVE");
    await navigate(bylawPath);
    await until(
      "document.body.textContent.includes('Bylaw read access is required')",
      "Bylaw read denial unavailable.",
    );
    assert.equal(
      await evaluate(
        "document.body.textContent.includes('Amended governing text')",
      ),
      false,
    );
    await bylawRole("EDIR_BYLAW_READ", "ACTIVE");
    await bylawRole("EDIR_BYLAW_MANAGE", "ACTIVE");
    await command("Emulation.setDeviceMetricsOverride", {
      width: 1365,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await navigate(`${path}?edir=${workspace.edirWorkspaceId}`);
    await until(
      "document.body.textContent.includes('Registration settings version 1')",
      "Executable registration terminology is inaccurate.",
    );
    checkpoint = "protected navigation and entry-only visibility";
    await navigate(`/workspace/${otherTenant}/edir`);
    await until(
      "document.body.textContent.includes('Access unavailable')",
      "Manipulated tenant route did not deny.",
    );
    await navigate(`${path}/members?edir=${workspace.edirWorkspaceId}`);
    await until(
      "document.body.textContent.includes('Membership register')",
      "Refresh failed.",
    );
    await click("Sign out");
    await until("location.pathname === '/login'", "Sign-out failed.");
    await login(entry);
    await navigate(path);
    await until(
      'document.body.textContent.includes("don\'t have access to Edir records")',
      "Entry-only access state unavailable.",
    );
    assert.equal(
      await evaluate(
        "Array.from(document.querySelectorAll('button')).some(b => ['Add member','Establish Edir','New Edir'].includes(b.textContent.trim()))",
      ),
      false,
    );
    await screenshot("10-entry-only-desktop");
    await click("Sign out");
    await until("location.pathname === '/login'", "Entry sign-out failed.");
    await navigate(`${path}/members`);
    await until(
      "location.pathname === '/login'",
      "Signed-out protected navigation did not redirect.",
    );
    await navigate(bylawPath);
    await until(
      "location.pathname === '/login'",
      "Signed-out bylaws navigation did not redirect.",
    );
    console.log(
      `[PASS] Real Edge desktop/mobile membership, E04 Family, and E02 Bylaws empty/draft/edit/adopt/reload/amendment/history, config terminology, independent permission denial and signed-out protected navigation. Screenshots: ${review}`,
    );
  } catch (error) {
    await failureScreenshot?.().catch(() => undefined);
    console.log(`Failure screenshot: ${join(review, "failed.png")}`);
    if (browserErrors.length)
      console.log(`Browser script error: ${browserErrors[0]}`);
    throw error;
  } finally {
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ id: 999999, method: "Browser.close" }));
      await delay(300);
      socket.close();
    }
    browser.kill();
    for (const tenant of tenants)
      await fixture.scope(tenant, async () => {
        for (const table of [
          "edir.bylaw_history",
          "edir.bylaw_version",
          "edir.relationship_history",
          "edir.relationship",
          "edir.membership_history",
          "edir.membership",
          "edir.rule_version",
          "edir.workspace",
          "audit.audit_event",
          "platform.person",
        ])
          await fixture.admin.query(`DELETE FROM ${table} WHERE tenant_id=$1`, [
            tenant,
          ]);
      });
    await fixture.cleanup(authIds);
    await disconnectDatabase();
    // Delete only this explicitly owned temporary browser profile, retain review images.
    if (
      dirname(resolve(profile)) === resolve(tmpdir()) &&
      profile.includes("biquedir-ux-profile-")
    )
      await rm(profile, { recursive: true, force: true }).catch(
        () => undefined,
      );
  }
}
main().catch((error) => {
  console.error(
    `UX browser verification failed during ${checkpoint}: ${failureReason || (error instanceof assert.AssertionError ? error.message : "Sensitive fixture details suppressed.")}`,
  );
  process.exitCode = 1;
});
