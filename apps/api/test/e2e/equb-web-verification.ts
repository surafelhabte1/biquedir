import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import {
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NestFactory } from "@nestjs/core";
import { auth } from "@biquedir/auth";
import { toNodeHandler } from "better-auth/node";
import { AppModule } from "../../src/app.module.js";
import { disconnectDatabase, withTenantTransaction } from "@biquedir/database";
import { createWorkspaceFixtures } from "../../../../packages/database/test/workspace-resolution-fixtures.ts";

async function main() {
  for (const value of [process.env.DATABASE_URL, process.env.DIRECT_URL])
    if (
      !value ||
      !["localhost", "127.0.0.1", "[::1]"].includes(new URL(value).hostname)
    )
      throw new Error("Local browser verification only.");
  const fixture = await createWorkspaceFixtures();
  const app = await NestFactory.create(AppModule, {
    logger: false,
    bodyParser: false,
  });
  let web: ReturnType<typeof spawn> | undefined,
    browser: ReturnType<typeof spawn> | undefined,
    socket: WebSocket | undefined;
  let tenant: string | undefined;
  const authIds: string[] = [];
  const profile = mkdtempSync(join(tmpdir(), "biquedir-equb-browser-"));
  const typingsPath = new URL("../../../web/next-env.d.ts", import.meta.url);
  const originalTypings = readFileSync(typingsPath);
  let failureCapture: (() => Promise<void>) | undefined;
  try {
    app
      .getHttpAdapter()
      .getInstance()
      .all("/api/auth/*splat", toNodeHandler(auth));
    await app.listen(3102, "127.0.0.1");
    const email = `equb-web-${randomUUID()}@example.test`,
      password = `Equb-${randomUUID()}!`;
    const account = await auth.api.signUpEmail({
      body: { email, password, name: "EQUB browser verification" },
    });
    authIds.push(account.user.id);
    const login = await auth.api.signInEmail({
      body: { email, password },
      asResponse: true,
    });
    const user = await fixture.user(account.user.id);
    tenant = await fixture.tenant();
    const access = await fixture.access(user, tenant);
    await fixture.entitlement(tenant, "EQUB");
    await fixture.entitlement(tenant, "EDIR");
    const roles: Record<string, string> = {};
    for (const code of [
      "EDIR_WORKSPACE_ACCESS",
      "EDIR_WORKSPACE_READ",
      "EQUB_WORKSPACE_ACCESS",
      "EQUB_WORKSPACE_READ",
      "EQUB_WORKSPACE_CREATE",
      "EQUB_TEMPLATE_READ",
      "EQUB_TEMPLATE_CREATE",
      "EQUB_CYCLE_READ",
      "EQUB_CYCLE_CREATE",
      "EQUB_CYCLE_CONFIGURE",
      "EQUB_PARTICIPATION_READ",
      "EQUB_PARTICIPATION_CREATE",
      "EQUB_CYCLE_ACTIVATE",
      "PERSON_READ",
      "PERSON_CREATE",
    ])
      roles[code] = (await fixture.grant(user, code, tenant, access)).role;
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET domain_scope='SHARED' WHERE role_id=ANY($1::uuid[])",
        [[roles.PERSON_READ, roles.PERSON_CREATE]],
      );
      await fixture.admin.query(
        "UPDATE platform.role_assignment SET domain_scope='SHARED' WHERE role_id=ANY($1::uuid[])",
        [[roles.PERSON_READ, roles.PERSON_CREATE]],
      );
    });
    const require = createRequire(
      new URL("../../../web/package.json", import.meta.url),
    );
    let webOutput = "";
    web = spawn(
      process.execPath,
      [
        require.resolve("next/dist/bin/next"),
        "dev",
        "--webpack",
        "--port",
        "3103",
      ],
      {
        cwd: new URL("../../../web", import.meta.url),
        windowsHide: true,
        stdio: "pipe",
        env: {
          ...process.env,
          API_ORIGIN: "http://127.0.0.1:3102",
          BIQUEDIR_EQUB_BROWSER_CHECK: "1",
        },
      },
    );
    for (const stream of [web.stdout, web.stderr])
      stream?.on("data", (chunk) => {
        webOutput = (webOutput + String(chunk)).slice(-4000);
      });
    async function wait<T>(
      work: () => Promise<T>,
      ready: (value: T) => boolean,
      label: string,
    ): Promise<T> {
      for (let i = 0; i < 180; i++) {
        try {
          const value = await work();
          if (ready(value)) return value;
        } catch {
          /* startup/render */
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      throw new Error(`Timed out: ${label}`);
    }
    try {
      await wait(
        () => fetch("http://localhost:3103/login"),
        (response) => response.ok,
        "web server",
      );
    } catch (error) {
      throw new Error(`${String(error)}\n${webOutput}`);
    }
    const executable =
      process.env.BIQUEDIR_BROWSER_PATH ??
      [
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      ].find(existsSync);
    assert(
      executable,
      "A local Chrome/Edge browser or BIQUEDIR_BROWSER_PATH is required for browser acceptance.",
    );
    browser = spawn(
      executable,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--remote-debugging-port=9317",
        `--user-data-dir=${profile}`,
        "about:blank",
      ],
      { windowsHide: true, stdio: "ignore" },
    );
    const targets = await wait(
      async () =>
        (await fetch("http://127.0.0.1:9317/json/list")).json() as Promise<
          { type: string; webSocketDebuggerUrl: string }[]
        >,
      (value) => value.some((item) => item.type === "page"),
      "browser",
    );
    socket = new WebSocket(
      targets.find((item) => item.type === "page")!.webSocketDebuggerUrl,
    );
    await new Promise<void>((resolve, reject) => {
      socket!.addEventListener("open", () => resolve(), { once: true });
      socket!.addEventListener("error", reject, { once: true });
    });
    let id = 0;
    const pending = new Map<
      number,
      { resolve: (value: any) => void; reject: (reason: unknown) => void }
    >();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (message.id) {
        const task = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) task?.reject(message.error);
        else task?.resolve(message.result);
      }
    });
    const command = (method: string, params: object = {}) =>
      new Promise<any>((resolve, reject) => {
        const key = ++id;
        pending.set(key, { resolve, reject });
        socket!.send(JSON.stringify({ id: key, method, params }));
      });
    async function evaluate(expression: string) {
      const result = await command("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails)
        throw new Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    }
    await command("Network.enable");
    for (const header of login.headers.getSetCookie()) {
      const [name, ...rest] = header.split(";")[0].split("=");
      await command("Network.setCookie", {
        name,
        value: rest.join("="),
        url: "http://localhost:3103",
        httpOnly: true,
      });
    }
    await command("Runtime.enable");
    const browserErrors: string[] = [];
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (message.method === "Runtime.exceptionThrown")
        browserErrors.push(message.params.exceptionDetails.text);
    });
    const review = mkdtempSync(join(tmpdir(), "biquedir-equb-review-"));
    async function screenshot(name: string) {
      const result = await command("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: true,
      });
      writeFileSync(
        join(review, name + ".png"),
        Buffer.from(result.data, "base64"),
      );
    }
    failureCapture = async () => {
      await screenshot("failed");
      console.log(`Failure screenshot: ${join(review, "failed.png")}`);
      console.log(await evaluate("document.body.innerText"));
    };
    async function navigate(path: string) {
      const previous = await evaluate("performance.timeOrigin");
      await command("Page.navigate", { url: "http://localhost:3103" + path });
      await wait(
        () =>
          evaluate(
            "performance.timeOrigin !== " +
              previous +
              " && document.readyState === 'complete'",
          ),
        Boolean,
        "route load",
      );
    }
    async function click(label: string) {
      const expression = `Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === ${JSON.stringify(label)} && !b.disabled)`;
      await wait(
        () => evaluate(`Boolean(${expression})`),
        Boolean,
        label + " available",
      );
      await evaluate(`(${expression}).click()`);
    }
    async function fill(form: string, values: Record<string, string>) {
      await wait(
        () =>
          evaluate(`Boolean(document.querySelector(${JSON.stringify(form)}))`),
        Boolean,
        "form available",
      );
      await evaluate(
        `(() => { const form = document.querySelector(${JSON.stringify(form)}); for (const [name, value] of Object.entries(${JSON.stringify(values)})) { const input = form.elements.namedItem(name); if (!input) throw Error('Field missing: ' + name); if(input.type==='checkbox') { if(input.checked !== (value==='true')) input.click(); continue; } const prototype=input.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value); input.dispatchEvent(new Event('input', {bubbles:true})); input.dispatchEvent(new Event('change', {bubbles:true})); } })()`,
      );
      // A checkbox may reveal a required field after React renders.
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    async function submit(form: string, values: Record<string, string>) {
      await fill(form, values);
      await evaluate(
        `document.querySelector(${JSON.stringify(form)}).requestSubmit()`,
      );
    }
    const root = `/workspace/${tenant}/equb`;
    await command("Emulation.setDeviceMetricsOverride", {
      width: 1365,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await navigate(root);
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("No EQUB has been established"),
      "authorized EQUB empty state",
    );
    assert(
      await evaluate("Boolean(document.querySelector('.application-shell'))"),
    );
    assert.equal(
      await evaluate("Boolean(document.querySelector('form'))"),
      false,
      "Overview must not expose setup forms",
    );
    await screenshot("01-empty-desktop");
    await click("Establish EQUB");
    await submit("[data-equb-establish]", {
      name: "Browser EQUB",
      venue: "Community hall",
      description: "Browser configured profile",
    });
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("Browser configured profile"),
      "workspace creation and profile",
    );
    const workspaceId = await evaluate(
      "new URLSearchParams(location.search).get('equb')",
    );
    assert(workspaceId);
    const query = `?equb=${workspaceId}`;
    await navigate(root + "/configuration" + query);
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("Create a draft cycle"),
      "separate configuration route",
    );
    await fill("[data-cycle-configuration]", {
      name: "First cycle",
      contributionAmount: "150",
      currency: "ETB",
      frequencyCode: "FORTNIGHTLY",
      frequencyIntervalDays: "14",
      durationPeriods: "10",
      memberCapacity: "10",
      allowMultiplePositions: "true",
      selectionMethod: "AGREED_ROTATION",
      paymentMethods: "CASH,BANK",
      payoutConditions: "Approved after verification",
      eligibilityRules: "Recorded person",
      missedContributionRules: "Contact coordinator",
      penalties: "Agreed rules",
      drawOrderRules: "Agreed order",
      cycleCompletionRules: "Complete agreed turns",
      hospitalityContribution: "20",
      sessionSchedule: "Every second Sunday",
      venue: "Community hall",
      expectedTurnCount: "10",
      saveTemplate: "true",
    });
    await submit("[data-cycle-configuration]", {
      templateName: "Reusable browser rules",
    });
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("Mark ready / configured"),
      "draft cycle detail",
    );
    const cycleId = await evaluate(
      "new URLSearchParams(location.search).get('cycle')",
    );
    const cycleQuery = query + `&cycle=${cycleId}`;
    await fill("[data-cycle-configuration]", { contributionAmount: "175" });
    assert(
      await evaluate(
        "Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Mark ready / configured').disabled",
      ),
      "Unsaved configuration must not be marked ready",
    );
    await submit("[data-cycle-configuration]", {});
    await wait(
      () => evaluate("document.body.innerText"),
      (text) =>
        text.includes("Rule version 2") &&
        text.includes("Draft configuration saved"),
      "draft revision",
    );
    await screenshot("02-configuration-desktop");
    await click("Mark ready / configured");
    await wait(
      () => evaluate("document.body.innerText"),
      (text) =>
        text.includes("Saved configuration") &&
        text.includes("FORTNIGHTLY") &&
        text.includes("Approved after verification"),
      "configured snapshot",
    );
    assert.equal(
      await evaluate(
        "Boolean(document.querySelector('[data-cycle-configuration]'))",
      ),
      false,
    );
    await navigate(root + "/cycles" + cycleQuery);
    await wait(
      () => evaluate("document.body.innerText"),
      (text) =>
        text.includes("Activation prerequisites") &&
        text.includes("Enroll at least one valid participation position"),
      "cycle detail readiness",
    );
    await screenshot("03-cycle-detail-desktop");
    await navigate(root + "/participants" + cycleQuery);
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("No participants yet"),
      "empty cycle roster",
    );
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("Activation prerequisites"),
      "roster readiness loaded",
    );
    assert(
      await evaluate(
        "Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Activate cycle').disabled",
      ),
    );
    await click("Add participant");
    await click("Create new person");
    await submit("[data-person-create]", {});
    assert(
      await evaluate("Boolean(document.querySelector('[aria-invalid=true]'))"),
      "Required Person fields show feedback",
    );
    await submit("[data-person-create]", {
      givenName: "Browser Person",
      fatherName: "Fixture",
    });
    await wait(
      () =>
        evaluate(
          "Boolean(document.querySelector('[data-participation-enroll]')) && document.body.innerText.includes('Browser Person Fixture')",
        ),
      Boolean,
      "Person creation",
    );
    assert.equal(
      await evaluate(
        "Boolean(document.querySelector('[data-person-create], [data-person-find]'))",
      ),
      false,
      "Selection hides irrelevant forms",
    );
    await submit("[data-participation-enroll]", { participationNo: "1" });
    await wait(
      () => evaluate("document.querySelector('tbody')?.innerText ?? ''"),
      (text) => text.includes("Browser Person Fixture"),
      "named roster",
    );
    await click("Add participant");
    await submit("[data-person-find]", { name: "NoSuchPersonFixture" });
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("No matching people"),
      "Person search empty state",
    );
    await submit("[data-person-find]", { name: "Browser Person" });
    await wait(
      () =>
        evaluate(
          "Boolean(document.querySelector('[aria-label=\"Select Browser Person Fixture\"]'))",
        ),
      Boolean,
      "Person lookup",
    );
    await evaluate(
      "document.querySelector('[aria-label=\"Select Browser Person Fixture\"]').click()",
    );
    await command("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    assert(
      await evaluate("document.documentElement.scrollWidth <= innerWidth"),
    );
    await screenshot("04-enrollment-mobile");
    await submit("[data-participation-enroll]", { participationNo: "2" });
    await wait(
      () => evaluate("document.querySelector('tbody')?.rows.length"),
      (count) => count === 2,
      "multiple-position roster",
    );
    assert(
      await evaluate("document.body.innerText.includes('Ready to activate')"),
    );
    assert(
      await evaluate("document.documentElement.scrollWidth <= innerWidth"),
    );
    await screenshot("05-roster-mobile");
    await command("Emulation.setDeviceMetricsOverride", {
      width: 1365,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await screenshot("06-roster-desktop");
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='INACTIVE' WHERE role_id=ANY($1::uuid[])",
        [[roles.EQUB_PARTICIPATION_CREATE, roles.EQUB_CYCLE_ACTIVATE]],
      );
    });
    await navigate(root + "/participants" + cycleQuery);
    await wait(
      () => evaluate("document.querySelector('tbody')?.rows.length"),
      (count) => count === 2,
      "read-only roster",
    );
    assert(
      !(await evaluate("document.body.innerText")).includes("Add participant"),
    );
    assert(
      !(await evaluate("document.body.innerText")).includes("Activate cycle"),
    );
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='ACTIVE' WHERE role_id=ANY($1::uuid[])",
        [[roles.EQUB_PARTICIPATION_CREATE, roles.EQUB_CYCLE_ACTIVATE]],
      );
    });
    await navigate(root + "/participants" + cycleQuery);
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("Ready to activate"),
      "restored activation authority",
    );
    await click("Activate cycle");
    await screenshot("07-activation-confirmation");
    await click("Confirm activation");
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("Ordinary participant setup is closed"),
      "active cycle",
    );
    assert(
      !(await evaluate("document.body.innerText")).includes("Add participant"),
    );
    await navigate(root + "/configuration" + cycleQuery);
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("Ordinary configuration changes are closed"),
      "ACTIVE configuration",
    );
    assert.equal(
      await evaluate(
        "Boolean(document.querySelector('[data-cycle-configuration]'))",
      ),
      false,
    );
    const restrictions = await evaluate(
      `(async () => { const path='/api/equb/tenants/${tenant}/workspaces/${workspaceId}/cycles/${cycleId}'; return Promise.all(['ready','activate'].map(async action => (await fetch(path+'/'+action,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status)); })()`,
    );
    assert.deepEqual(
      restrictions,
      [409, 409],
      "ACTIVE restrictions remain server enforced",
    );
    await command("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    assert(
      await evaluate("document.documentElement.scrollWidth <= innerWidth"),
    );
    await screenshot("08-active-configuration-mobile");
    await navigate(root + "/configuration" + query);
    await wait(
      () =>
        evaluate(
          "Boolean(document.querySelector('#cycle-template option[value]:not([value=\"\"])'))",
        ),
      Boolean,
      "reusable template",
    );
    await fill("[data-cycle-configuration]", { name: "Template cycle" });
    const templateId = await evaluate(
      "document.querySelector('#cycle-template option[value]:not([value=\"\"])').value",
    );
    await evaluate(
      `(() => { const select=document.querySelector('#cycle-template'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,${JSON.stringify(templateId)}); select.dispatchEvent(new Event('change',{bubbles:true})); })()`,
    );
    await wait(
      () =>
        evaluate(
          "Boolean(document.querySelector('[name=contributionAmount]'))",
        ),
      (value) => !value,
      "template suppresses manual rules",
    );
    assert(
      await evaluate("document.documentElement.scrollWidth <= innerWidth"),
    );
    await screenshot("09-template-configuration-mobile");
    await submit("[data-cycle-configuration]", {});
    await wait(
      () => evaluate("document.body.innerText"),
      (text) =>
        text.includes("Template cycle") &&
        text.includes("Mark ready / configured"),
      "template cycle creation",
    );
    await navigate(root + query);
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("First cycle") && text.includes("Template cycle"),
      "overview summary",
    );
    assert.equal(
      await evaluate("Boolean(document.querySelector('form'))"),
      false,
    );
    assert(
      await evaluate("document.documentElement.scrollWidth <= innerWidth"),
    );
    await screenshot("10-overview-mobile");
    await command("Emulation.setDeviceMetricsOverride", {
      width: 1365,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await screenshot("11-overview-desktop");
    await click("Establish EQUB");
    await submit("[data-equb-establish]", {
      name: "Second EQUB",
      description: "Independent second workspace",
    });
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("Independent second workspace"),
      "second workspace",
    );
    await evaluate(
      `(() => { const select=document.querySelector('#equb-workspace'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,${JSON.stringify(workspaceId)}); select.dispatchEvent(new Event('change',{bubbles:true})); })()`,
    );
    await wait(
      () => evaluate("document.body.innerText"),
      (text) =>
        text.includes("Browser configured profile") &&
        text.includes("First cycle"),
      "workspace selection preserves cycle context",
    );
    await navigate("/welcome");
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("EDIR") && text.includes("EQUB"),
      "dual-product selector",
    );
    await evaluate(
      `document.querySelector('a[href="/workspace/${tenant}/edir"]').click()`,
    );
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("EDIR") && !!text.includes("Edir"),
      "EDIR product switch",
    );
    assert(
      !(
        await evaluate(
          "document.querySelector('.primary-navigation').innerText",
        )
      ).includes("Cycles"),
    );
    await screenshot("12-edir-switch-desktop");
    await navigate("/welcome");
    await wait(
      () =>
        evaluate(
          `Boolean(document.querySelector('a[href="/workspace/${tenant}/equb"]'))`,
        ),
      Boolean,
      "return selector",
    );
    await evaluate(
      `document.querySelector('a[href="/workspace/${tenant}/equb"]').click()`,
    );
    await wait(
      () =>
        evaluate(
          "Boolean(document.querySelector('.equb-workspace .ui-page-header'))",
        ),
      Boolean,
      "EQUB product switch",
    );
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='INACTIVE' WHERE role_id=ANY($1::uuid[])",
        [[roles.EQUB_WORKSPACE_READ]],
      );
    });
    await navigate(root + "/participants" + cycleQuery);
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("don't have access to these records"),
      "record permission denial",
    );
    assert.equal(
      await evaluate("Boolean(document.querySelector('tbody'))"),
      false,
    );
    await screenshot("13-record-denied");
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='INACTIVE' WHERE role_id=ANY($1::uuid[])",
        [[roles.EQUB_WORKSPACE_ACCESS]],
      );
    });
    await navigate(root + "/configuration" + cycleQuery);
    await wait(
      () => evaluate("document.body.innerText"),
      (text) => text.includes("Access unavailable"),
      "product context denial",
    );
    await withTenantTransaction(tenant, async (tx) => {
      assert.equal(await tx.equbCycleParticipation.count(), 2);
      assert.equal(await tx.platformUserAccount.count(), 1);
      assert.equal(await tx.equbTemplate.count(), 1);
      const mainCycle = await tx.equbCycle.findFirstOrThrow({
        where: { name: "First cycle" },
      });
      assert.equal(mainCycle.lifecycleStatus, "ACTIVE");
      assert.equal(
        await tx.equbCycleRuleSnapshot.count({
          where: { equbCycleId: mainCycle.equbCycleId },
        }),
        2,
      );
      assert.equal(await tx.edirMembership.count(), 0);
    });
    assert.deepEqual(browserErrors, [], "No uncaught browser script errors");
    await command("Network.clearBrowserCookies");
    await navigate(root + "/participants" + cycleQuery);
    await wait(
      () => evaluate("location.pathname"),
      (path) => path === "/login",
      "unauthenticated redirect",
    );
    console.log(
      `[PASS] Real-browser routed EQUB establishment/selection, cycle create/reconfigure/READY/template reuse, Person search/create, cycle roster/readiness, confirmed activation and ACTIVE server restrictions, EDIR/EQUB switching, empty/denied/session states and desktop/mobile layouts. Screenshots: ${review}`,
    );
  } catch (error) {
    await failureCapture?.().catch(() => undefined);
    throw error;
  } finally {
    socket?.close();
    async function stop(child: ReturnType<typeof spawn> | undefined) {
      if (!child || child.exitCode !== null) return;
      const exited = new Promise((resolve) => child.once("exit", resolve));
      child.kill();
      await exited;
    }
    await stop(browser);
    await stop(web);
    await app.close();
    // Restore only our isolated server's generated reference; preserve concurrent edits.
    if (readFileSync(typingsPath, "utf8").includes(".next/equb-browser-check/"))
      writeFileSync(typingsPath, originalTypings);
    if (tenant)
      await fixture.scope(tenant, async () => {
        for (const table of [
          "audit.audit_event",
          "equb.participation_history",
          "equb.cycle_participation",
          "equb.cycle_rule_snapshot",
          "equb.cycle",
          "equb.template",
          "equb.workspace",
          "platform.user_account",
        ])
          await fixture.admin.query(`DELETE FROM ${table} WHERE tenant_id=$1`, [
            tenant,
          ]);
      });
    await fixture.cleanup(authIds);
    await disconnectDatabase();
    // Only delete this verified, freshly created temporary browser profile.
    assert(profile.startsWith(join(tmpdir(), "biquedir-equb-browser-")));
    rmSync(profile, { recursive: true, force: true });
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
