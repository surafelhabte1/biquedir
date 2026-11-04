import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { createServer } from "node:net";
import { disconnectDatabase } from "@biquedir/database";
import { createWebContextFixtures } from "./web-context-fixtures.ts";

let checkpoint = "startup";
async function main() {
  const origin = process.env.BIQUEDIR_AUTH_UI_ORIGIN ?? process.env.WEB_ORIGIN;
  if (!origin) throw new Error("Set WEB_ORIGIN or BIQUEDIR_AUTH_UI_ORIGIN before running browser verification.");
  for (const value of [origin, process.env.DATABASE_URL, process.env.DIRECT_URL]) if (!value || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(value).hostname)) throw Error("Local browser verification only.");
  assert((await fetch(`${origin}/login`)).ok, "A local web/API development server is required.");
  const password = `Local-${randomUUID()}!`;
  const fixture = await createWebContextFixtures(password, `-${randomUUID()}`);
  const profile = await mkdtemp(join(tmpdir(), "biquedir-auth-profile-"));
  const review = await mkdtemp(join(tmpdir(), "biquedir-auth-review-"));
  const probe = createServer(); await new Promise<void>(r => probe.listen(0, "127.0.0.1", r));
  const port = (probe.address() as { port: number }).port; await new Promise<void>(r => probe.close(() => r()));
  const executable = process.env.BIQUEDIR_BROWSER_PATH ?? ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"].find(existsSync);
  assert(executable, "A local Chrome/Edge browser is required.");
  const browser = spawn(executable, ["--headless=new", "--no-first-run", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"], { windowsHide: true, stdio: "ignore" });
  let socket: WebSocket | undefined;
  let captureFailure: (() => Promise<void>) | undefined;
  const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
  try {
    let target: { webSocketDebuggerUrl: string } | undefined;
    for (let attempt = 0; attempt < 100; attempt++) {
      try { const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as { type: string; webSocketDebuggerUrl: string }[]; target = targets.find(t => t.type === "page"); if (target) break; } catch { /* browser startup */ }
      await delay(100);
    }
    assert(target);
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((r, reject) => { socket!.addEventListener("open", () => r(), { once: true }); socket!.addEventListener("error", reject, { once: true }); });
    let sequence = 0;
    const pending = new Map<number, { resolve: (value: any) => void; reject: (error: unknown) => void }>();
    const errors: string[] = [];
    socket.addEventListener("message", event => {
      const message = JSON.parse(String(event.data));
      if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.text);
      const task = pending.get(message.id); if (task) { pending.delete(message.id); if (message.error) task.reject(message.error); else task.resolve(message.result); }
    });
    function command(method: string, params: object = {}): Promise<any> { const id = ++sequence; return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); socket!.send(JSON.stringify({ id, method, params })); }); }
    async function evaluate(expression: string) { const result = await command("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw Error("Browser interaction failed."); return result.result.value; }
    async function until(expression: string) { for (let i = 0; i < 160; i++) { if (await evaluate(expression)) return; await delay(150); } throw Error("Browser state timed out."); }
    async function navigate(path: string) { const previous = await evaluate("performance.timeOrigin"); await command("Page.navigate", { url: origin + path }); await until(`performance.timeOrigin !== ${previous} && document.readyState === 'complete'`); }
    async function screenshot(name: string) { const result = await command("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); await writeFile(join(review, name + ".png"), Buffer.from(result.data, "base64")); }
    async function viewport(width: number) { await command("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 }); }
    async function fits() { assert(await evaluate("document.documentElement.scrollWidth <= innerWidth"), "Page must fit the viewport"); }
    captureFailure = () => screenshot("failed");
    await command("Network.enable"); await command("Runtime.enable");
    await viewport(1365); await navigate("/login");
    assert(!(await evaluate("document.body.innerText")).includes("EDIR & EQUB"), "Login branding must be neutral");
    await evaluate("document.querySelector('#email').focus()");
    await command("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await command("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    assert.equal(await evaluate("document.activeElement.id"), "password");
    assert(await evaluate("getComputedStyle(document.activeElement).outlineStyle !== 'none'"), "Keyboard focus must be visible");
    await screenshot("01-login-desktop"); await viewport(390); await fits(); await screenshot("02-login-mobile");
    const colors = await evaluate(`(() => { const s=getComputedStyle(document.documentElement); return Object.fromEntries(['primary','ink','muted','canvas','focus','control-border','success','warning','error'].map(k=>[k,s.getPropertyValue('--ui-'+k).trim()])); })()`);
    function luminance(hex: string) { const values = hex.replace("#", "").match(/../g)!.map(value => parseInt(value, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4); return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722; }
    function contrast(a: string, b: string) { const values = [luminance(a), luminance(b)].sort((x, y) => y - x); return (values[0] + 0.05) / (values[1] + 0.05); }
    for (const [foreground, background] of [[colors.primary, "#ffffff"], [colors.ink, colors.canvas], [colors.muted, "#ffffff"]]) assert(contrast(foreground, background) >= 4.5, "Normal text contrast must meet 4.5:1");
    for (const value of [colors.focus, colors["control-border"]]) assert(contrast(value, "#ffffff") >= 3, "Focus/control contrast must meet 3:1");
    assert.equal(colors.success, "#226347"); assert.equal(colors.warning, "#785719"); assert.equal(colors.error, "#a32c2c");
    for (const scenario of fixture.scenarios) {
      checkpoint = `real login and entry: ${scenario.name}`;
      await command("Network.clearBrowserCookies"); await viewport(1365); await navigate("/login");
      await evaluate(`(() => { const form=document.querySelector('form'); form.elements.namedItem('email').value=${JSON.stringify(scenario.email)}; form.elements.namedItem('password').value=${JSON.stringify(password)}; form.requestSubmit(); })()`);
      const single = scenario.paths.length === 1;
      await until(single ? `location.pathname === ${JSON.stringify(scenario.paths[0])} && !!document.querySelector('.application-shell')` : scenario.paths.length ? "!!document.querySelector('[aria-label=\"Available destinations\"]')" : "document.body.innerText.includes('No workspace access')");
      if (scenario.paths.length > 1) {
        assert.deepEqual((await evaluate("Array.from(document.querySelectorAll('.destination-link')).map(a=>a.getAttribute('href'))")).sort(), [...scenario.paths].sort());
        assert(await evaluate("document.querySelector('.destination-account button').classList.contains('ui-button--ghost')"));
        assert(!(await evaluate("document.body.innerText")).toLowerCase().includes("context"));
        if (scenario.name === "dual" || scenario.name === "multiple") { await screenshot(`${scenario.name}-selector-desktop`); await viewport(390); await fits(); await screenshot(`${scenario.name}-selector-mobile`); }
        await evaluate(`document.querySelector('.destination-link[href="${scenario.paths[0]}"]').click()`);
        await until(`location.pathname === ${JSON.stringify(scenario.paths[0])} && !!document.querySelector('.application-shell')`);
      }
      if (scenario.paths.length) {
        const switchText = await evaluate("document.querySelector('.header-actions a[href=\"/contexts\"]')?.textContent ?? ''");
        assert.equal(Boolean(switchText), !single);
        if (scenario.name === "dual") assert.equal(switchText, "Switch product");
        if (scenario.name === "multiple-edir") assert.equal(switchText, "Switch organization");
        if (scenario.name === "mixed") assert.equal(switchText, "Switch destination");
        if (["edir", "equb", "platform"].includes(scenario.name)) { await screenshot(`${scenario.name}-entry-desktop`); await viewport(390); await fits(); await screenshot(`${scenario.name}-entry-mobile`); }
        if (!single) {
          await evaluate("document.querySelector('.header-actions a[href=\"/contexts\"]').click()");
          await until("!!document.querySelector('[aria-label=\"Available destinations\"]')");
          assert.deepEqual((await evaluate("Array.from(document.querySelectorAll('.destination-link')).map(a=>a.getAttribute('href'))")).sort(), [...scenario.paths].sort());
        }
      }
      if (scenario.name === "platform") {
        const tenantPath = fixture.scenarios.find(s => s.name === "edir")!.paths[0];
        await navigate(tenantPath); await until("document.body.innerText.includes('Access unavailable')");
        assert(!(await evaluate("Boolean(document.querySelector('.application-shell'))")));
      }
      if (scenario.name === "dual-edir" || scenario.name === "dual-equb") {
        const denied = scenario.paths[0].replace(/\/(edir|equb)$/, scenario.name === "dual-edir" ? "/equb/configuration" : "/edir/members");
        await navigate(denied); await until("document.body.innerText.includes('Access unavailable')");
      }
      console.log(`[PASS] Browser entry and switching: ${scenario.name}`);
    }
    await command("Network.clearBrowserCookies"); await navigate("/platform"); await until("location.pathname === '/login'");
    assert.deepEqual(errors, [], "No uncaught browser script errors");
    console.log(`[PASS] Actual login, authorized automatic/selected entry, platform isolation, switching, desktop/mobile layouts, keyboard focus and contrast. Screenshots: ${review}`);
  } catch (error) { await captureFailure?.().catch(() => undefined); console.log(`Review screenshots: ${review}`); throw error; }
  finally {
    if (socket?.readyState === WebSocket.OPEN) { socket.send(JSON.stringify({ id: 999999, method: "Browser.close" })); await delay(250); socket.close(); }
    browser.kill(); await fixture.cleanup(); await disconnectDatabase();
    if (dirname(resolve(profile)) === resolve(tmpdir()) && profile.includes("biquedir-auth-profile-")) await rm(profile, { recursive: true, force: true });
  }
}
main().catch(() => { console.error(`Authentication entry browser verification failed at ${checkpoint}; fixture credentials suppressed.`); process.exitCode = 1; });
