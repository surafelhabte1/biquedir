import { auth, resolveWorkspaceContexts } from "@biquedir/auth";
import { createWorkspaceFixtures } from "../../../../packages/database/test/workspace-resolution-fixtures.ts";

/** Explicit local test setup only. No production startup path imports this file. */
export async function createWebContextFixtures(
  password: string,
  identitySuffix = "",
) {
  if (process.env.NODE_ENV === "production")
    throw new Error("Local fixtures are unavailable in production mode.");
  for (const key of ["DATABASE_URL", "DIRECT_URL"]) {
    const value = process.env[key];
    if (
      !value ||
      !["localhost", "127.0.0.1", "[::1]"].includes(new URL(value).hostname)
    )
      throw new Error("Fixtures require local database connections.");
  }
  const fixture = await createWorkspaceFixtures();
  const ids: string[] = [];
  const scenarios: {
    name: string;
    email: string;
    cookie: string;
    paths: string[];
  }[] = [];
  try {
    for (const name of [
      "no-access",
      "edir",
      "equb",
      "dual",
      "multiple",
      "platform",
      "mixed",
      "dual-edir",
      "dual-equb",
      "multiple-edir",
    ]) {
      const email = `p02b2-${name}${identitySuffix}@example.test`;
      // A collision must fail, never adopt or overwrite an existing identity.
      const created = await auth.api.signUpEmail({
        body: { name: `P02-B2 ${name}`, email, password },
      });
      ids.push(created.user.id);
      const response = await auth.api.signInEmail({
        body: { email, password },
        asResponse: true,
      });
      const cookie = response.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ");
      const user = await fixture.user(created.user.id);
      const paths: string[] = [];
      if (name !== "no-access" && name !== "platform") {
        for (let i = 0; i < (name.startsWith("multiple") ? 2 : 1); i++) {
          const tenant = await fixture.tenant();
          await fixture.admin.query(
            "UPDATE platform.tenant SET name=$1 WHERE tenant_id=$2",
            [`P02-B2 ${name} organization ${i + 1}`, tenant],
          );
          const access = await fixture.access(user, tenant);
          const products = name.startsWith("dual")
            ? ["EDIR", "EQUB"]
            : [
                name === "equb" || (name !== "multiple-edir" && i === 1)
                  ? "EQUB"
                  : "EDIR",
              ];
          for (const product of products) {
            await fixture.entitlement(tenant, product);
            if (
              (name === "dual-edir" && product !== "EDIR") ||
              (name === "dual-equb" && product !== "EQUB")
            )
              continue;
            await fixture.grant(
              user,
              `${product}_WORKSPACE_ACCESS`,
              tenant,
              access,
            );
            paths.push(`/workspace/${tenant}/${product.toLowerCase()}`);
          }
        }
      }
      if (name === "platform" || name === "mixed") {
        await fixture.grant(user, "PLATFORM_ACCESS");
        paths.push("/platform");
      }
      scenarios.push({ name, email, cookie, paths });
    }
    const expected = [
      "NO_ACCESS",
      "SINGLE_TENANT_SINGLE_PRODUCT",
      "SINGLE_TENANT_SINGLE_PRODUCT",
      "SINGLE_TENANT_MULTIPLE_PRODUCTS",
      "MULTIPLE_TENANTS",
      "PLATFORM_ONLY",
      "MIXED_PLATFORM_AND_TENANT",
      "SINGLE_TENANT_SINGLE_PRODUCT",
      "SINGLE_TENANT_SINGLE_PRODUCT",
      "MULTIPLE_TENANTS",
    ];
    for (let i = 0; i < ids.length; i++) {
      if ((await resolveWorkspaceContexts(ids[i]!)).state !== expected[i])
        throw new Error("Fixture state mismatch.");
    }
    return { scenarios, cleanup: () => fixture.cleanup(ids) };
  } catch (error) {
    await fixture.cleanup(ids);
    throw error;
  }
}
