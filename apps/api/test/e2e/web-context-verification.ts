import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { NestFactory } from "@nestjs/core";
import { auth } from "@biquedir/auth";
import { toNodeHandler } from "better-auth/node";
import { AppModule } from "../../src/app.module.js";
import { createWebContextFixtures } from "./web-context-fixtures.ts";
import {
  prisma,
  disconnectDatabase,
} from "../../../../packages/database/src/index.ts";

let checkpoint = "startup";
async function main() {
  const app = await NestFactory.create(AppModule, {
    logger: false,
    bodyParser: false,
  });
  let fixture: Awaited<ReturnType<typeof createWebContextFixtures>> | undefined;
  let web: ReturnType<typeof spawn> | undefined;
  try {
    app
      .getHttpAdapter()
      .getInstance()
      .all("/api/auth/*splat", toNodeHandler(auth));
    await app.listen(3100, "localhost");
    console.log("[INFO] Test API started.");
    fixture = await createWebContextFixtures(
      `P02B2-${randomUUID()}!`,
      `-${randomUUID()}`,
    );
    console.log("[INFO] Controlled web fixtures prepared.");
    const require = createRequire(
      new URL("../../../web/package.json", import.meta.url),
    );
    web = spawn(
      process.execPath,
      [require.resolve("next/dist/bin/next"), "start", "--port", "3101"],
      {
        cwd: new URL("../../../web", import.meta.url),
        windowsHide: true,
        stdio: "ignore",
        env: {
          ...process.env,
          BIQUEDIR_API_ORIGIN: "http://localhost:3100",
          BIQUEDIR_EQUB_BROWSER_CHECK: "1",
        },
      },
    );
    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (web.exitCode !== null)
        throw new Error("Web server exited before readiness.");
      try {
        if ((await fetch("http://localhost:3101/login")).ok) {
          ready = true;
          break;
        }
      } catch {
        /* startup */
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert(ready, "Web readiness timeout");
    console.log("[INFO] Built web server ready.");
    async function page(path: string, cookie = "") {
      return fetch(`http://localhost:3101${path}`, {
        headers: { cookie },
        redirect: "manual",
      });
    }
    async function redirected(
      path: string,
      cookie: string,
      destination: string,
    ) {
      const response = await page(path, cookie);
      if (response.status === 307) {
        assert.equal(response.headers.get("location"), destination);
      } else {
        // Loading boundaries can begin streaming before Next emits the redirect.
        assert.equal(
          response.status,
          200,
          `${path} must redirect to ${destination}`,
        );
        const html = await response.text();
        const redirect = html.match(
          /<meta[^>]*id="__next-page-redirect"[^>]*>/,
        )?.[0];
        assert(
          redirect?.includes(`url=${destination}"`),
          `${path} must emit the correct streamed redirect`,
        );
        assert(
          !html.includes('class="application-shell"'),
          "Unauthenticated routes must not expose a protected shell",
        );
      }
    }
    await redirected("/welcome", "", "/login");
    const loginHtml = await (await page("/login")).text();
    assert(loginHtml.includes('class="shell"'));
    assert(!loginHtml.includes('class="application-shell"'));
    await redirected("/contexts", "", "/login");
    await redirected("/platform", "", "/login");
    await redirected(`/workspace/${randomUUID()}/edir`, "", "/login");
    const [
      none,
      edir,
      equb,
      dual,
      multiple,
      platform,
      mixed,
      dualEdir,
      dualEqub,
      multipleEdir,
    ] = fixture.scenarios;
    assert(
      (await (await page("/welcome", none!.cookie)).text()).includes(
        "No workspace access",
      ),
    );
    for (const scenario of [edir!, equb!, platform!, dualEdir!, dualEqub!]) {
      await redirected("/welcome", scenario.cookie, scenario.paths[0]!);
      await redirected("/login", scenario.cookie, "/welcome");
    }
    for (const scenario of [dual!, multiple!, mixed!, multipleEdir!]) {
      const response = await page("/contexts", scenario.cookie);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert(html.includes("Choose where to continue"));
      assert(html.includes('class="shell"'));
      assert(!html.includes('class="application-shell"'));
      for (const path of scenario.paths)
        assert(html.includes(`href="${path}"`));
      assert(!html.includes(edir!.paths[0]!)); // another user's context is absent
      assert.equal(html.includes('href="/platform"'), scenario === mixed);
    }
    for (const scenario of [
      edir!,
      equb!,
      dual!,
      multiple!,
      platform!,
      mixed!,
      dualEdir!,
      dualEqub!,
      multipleEdir!,
    ]) {
      checkpoint = `authorized shell: ${scenario.name}`;
      for (const path of scenario.paths) {
        for (let reload = 0; reload < 2; reload++) {
          const response = await page(path, scenario.cookie);
          assert.equal(response.status, 200);
          const html = await response.text();
          assert(html.includes("BIQUEDIR"));
          assert(
            html.includes(
              path === "/platform"
                ? "Platform Administration"
                : `P02-B2 ${scenario.name} organization`,
            ),
          );
          assert(!html.includes("Access unavailable"));
          assert(html.includes('class="application-shell"'));
          assert(!html.includes('class="shell"'));
          const context =
            path === "/platform"
              ? "Platform Administration"
              : path.endsWith("/edir")
                ? "EDIR"
                : "EQUB";
          assert(html.includes(`aria-label="${context} primary navigation"`));
          const nav = html.match(
            /<nav[^>]*id="primary-navigation-links"[^>]*>(.*?)<\/nav>/s,
          )?.[1];
          assert(nav);
          const labels =
            context === "EDIR"
              ? ["Overview", "Members", "Rules &amp; Bylaws"]
              : context === "EQUB"
                ? ["Overview", "Cycles", "Configuration"]
                : ["Overview"];
          assert.equal((nav.match(/<a /g) ?? []).length, labels.length);
          for (const label of labels) assert(nav.includes(`>${label}</a>`));
          assert(nav.includes(`href="${path}"`));
          assert(nav.includes('aria-current="page"'));
          assert(nav.includes("Overview"));
          assert(!nav.includes(path.endsWith("/edir") ? "/equb" : "/edir"));
          assert(html.includes('href="#main-content">Skip to content'));
          assert(html.includes('id="main-content"'));
          assert(html.includes('aria-controls="primary-navigation-links"'));
          assert(html.includes('aria-expanded="false"'));
          assert(html.includes('aria-label="Account"'));
          if (path !== "/platform") {
            assert(html.includes(">Organization</span>"));
            assert(
              !html.includes("EDIR Workspace") &&
                !html.includes("EQUB Workspace"),
            );
          }
          const canSwitch = [dual, multiple, mixed, multipleEdir].includes(
            scenario,
          );
          assert.equal(
            html.includes('href="/contexts">Switch '),
            canSwitch,
          );
          assert(!html.includes('href="/welcome">Available contexts'));
          if (canSwitch) assert(html.includes(`>${scenario === dual ? "Switch product" : scenario === multipleEdir ? "Switch organization" : scenario === mixed ? "Switch destination" : "Switch organization or product"}</a>`));
        }
      }
    }
    // Explicit selector stays a selector even if a destination disappears or
    // someone opens it directly with just one remaining destination.
    for (const scenario of [edir!, equb!, platform!, dualEdir!, dualEqub!]) {
      checkpoint = `explicit selector: ${scenario.name}`;
      const response = await page("/contexts", scenario.cookie);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert(html.includes(`href="${scenario.paths[0]}"`));
      assert.deepEqual(
        [...html.matchAll(/href="(\/workspace\/[^\"]+)"/g)].map(
          (match) => match[1],
        ),
        scenario.paths.filter((path) => path !== "/platform"),
        "Explicit selection exposes only server-authorized product choices",
      );
    }
    // Tenant entitlement to both products does not grant the user both contexts.
    for (const scenario of [dualEdir!, dualEqub!]) {
      checkpoint = `restricted dual-product routes: ${scenario.name}`;
      const allowed = scenario.paths[0]!;
      const denied = allowed.replace(
        /\/(edir|equb)$/,
        allowed.endsWith("/edir") ? "/equb" : "/edir",
      );
      const suffixes = denied.endsWith("/equb")
        ? ["", "/cycles", "/participants", "/configuration"]
        : ["", "/members", "/rules-and-bylaws"];
      const tenantId = allowed.split("/")[2]!;
      const resolution = await (
        await fetch("http://localhost:3100/api/platform/workspace-resolution", {
          headers: { cookie: scenario.cookie },
        })
      ).json();
      assert.deepEqual(resolution.tenants[0].products, [
        allowed.endsWith("/edir") ? "EDIR" : "EQUB",
      ]);
      assert.equal(
        (
          await fetch(
            `http://localhost:3100/api/platform/context/tenant/${tenantId}/${denied.endsWith("/edir") ? "EDIR" : "EQUB"}`,
            { headers: { cookie: scenario.cookie } },
          )
        ).status,
        403,
      );
      for (const suffix of suffixes) {
        const html = await (
          await page(denied + suffix, scenario.cookie)
        ).text();
        assert(html.includes("Access unavailable"));
        assert(
          !html.includes('class="application-shell"'),
          "Denied direct routes must not render the product shell",
        );
      }
    }
    // Revisit a previously successful URL under a different current session.
    checkpoint = "cross-session and cross-tenant direct routes";
    const previousContext = await (
      await page(edir!.paths[0]!, equb!.cookie)
    ).text();
    assert(previousContext.includes("Access unavailable"));
    assert(!previousContext.includes("P02-B2 edir organization"));
    for (const path of [edir!.paths[0]!, equb!.paths[0]!]) {
      const html = await (await page(path, platform!.cookie)).text();
      assert(html.includes("Access unavailable"));
      assert(!html.includes('class="application-shell"'), "Platform access must not imply tenant authority");
    }
    for (const path of [
      equb!.paths[0]!,
      edir!.paths[0]!.replace(/edir$/, "equb"),
      "/platform",
      `/workspace/${randomUUID()}/edir`,
    ]) {
      const html = await (await page(path, edir!.cookie)).text();
      assert(html.includes("Access unavailable"));
      assert(!html.includes("P02-B2 equb organization"));
    }
    const original = prisma.platformUserAccount.findUnique;
    checkpoint = "controlled backend outage";
    try {
      prisma.platformUserAccount.findUnique = (() => {
        throw new Error("Controlled outage");
      }) as typeof original;
      for (const path of ["/welcome", edir!.paths[0]!, "/platform"]) {
        const response = await page(path, edir!.cookie);
        // Next may stream a 200 before the server error. No protected content may render.
        const html = await response.text();
        assert(!html.includes("No workspace access"));
        assert(!html.includes("P02-B2 edir organization"));
        assert(!html.includes('class="application-shell"'));
        // A streamed RSC error can precede client rendering of the accepted error UI.
        assert(
          html.includes("Service unavailable") ||
            response.status === 500 ||
            /:E\{\\?"digest\\?":/.test(html),
          "An outage must emit the error boundary or an explicit server error",
        );
      }
    } finally {
      prisma.platformUserAccount.findUnique = original;
    }
    // Browser rewrite stays on the approved 3000/3001 topology. This isolated
    // HTTP test verifies API sign-out invalidates subsequent server-page access.
    const signedOut = await fetch("http://localhost:3100/api/auth/sign-out", {
      method: "POST",
      headers: {
        cookie: edir!.cookie,
        origin: "http://localhost:3000",
        "content-type": "application/json",
      },
      body: "{}",
    });
    assert.equal(signedOut.status, 200);
    await redirected(edir!.paths[0]!, edir!.cookie, "/login");
    console.log(
      "[PASS] Built web EDIR-only, EQUB-only, dual authorized/restricted products, multi-tenant same-product selection, server-derived switches, direct-route denial, refresh/outage and sign-out.",
    );
  } finally {
    if (web && web.exitCode === null) {
      await new Promise<void>((resolve) => {
        web!.once("exit", () => resolve());
        web!.kill();
      });
    }
    await app.close();
    if (fixture) await fixture.cleanup();
    await disconnectDatabase();
  }
  console.log("BIQUEDIR WEB CONTEXT VERIFICATION PASS (fixtures cleaned)");
}
main().catch((error) => {
  console.error(
    `Web context verification failed at ${checkpoint}: ${error instanceof assert.AssertionError ? error.stack : "Credential details suppressed. Ensure ports 3100/3101 are free and the isolated production build exists."}`,
  );
  process.exitCode = 1;
});
