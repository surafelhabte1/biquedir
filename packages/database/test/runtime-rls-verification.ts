import { PrismaPg } from "@prisma/adapter-pg";
import {
  PrismaClient,
  Prisma,
} from "../generated/client/client.ts";

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  throw new Error("DATABASE_URL is required.");
}

const adapter = new PrismaPg(DATABASE_URL);

const prisma = new PrismaClient({
  adapter,
});

const TENANT_A = "10000000-0000-4000-8000-000000000001";
const TENANT_B = "20000000-0000-4000-8000-000000000002";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function setTenantContext(
  tx: Prisma.TransactionClient,
  tenantId: string,
): Promise<void> {
  await tx.$executeRaw`
    SELECT set_config('app.tenant_id', ${tenantId}, true)
  `;
}

async function withTenantTransaction<T>(
  tenantId: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await setTenantContext(tx, tenantId);
    return work(tx);
  });
}

async function main(): Promise<void> {
  console.log("");
  console.log("=== Prisma / RLS Runtime Verification ===");

  // ----------------------------------------------------------
  // A. Confirm actual connected role
  // ----------------------------------------------------------

  const roleRows = await prisma.$queryRaw<
    Array<{
      current_user: string;
      session_user: string;
      rolsuper: boolean;
      rolbypassrls: boolean;
    }>
  >`
    SELECT
      current_user,
      session_user,
      r.rolsuper,
      r.rolbypassrls
    FROM pg_roles r
    WHERE r.rolname = current_user
  `;

  assert(roleRows.length === 1, "Could not resolve current PostgreSQL role.");

  const role = roleRows[0];

  console.log(`Connected role: ${role.current_user}`);

  assert(
    role.current_user === "biquedir_app",
    "Runtime test is not connected as biquedir_app.",
  );

  assert(role.rolsuper === false, "Application role must not be SUPERUSER.");
  assert(role.rolbypassrls === false, "Application role must not BYPASSRLS.");

  console.log("[PASS] Runtime connection uses restricted application role.");

  // ----------------------------------------------------------
  // B. Missing tenant context must expose zero tenant rows
  // ----------------------------------------------------------

  const withoutContext = await prisma.platformPerson.findMany({
    take: 10,
  });

  assert(
    withoutContext.length === 0,
    "Tenant rows were visible without tenant context.",
  );

  console.log("[PASS] Missing tenant context exposes zero PlatformPerson rows.");

  // ----------------------------------------------------------
  // C. Create isolated test data through tenant transactions
  // ----------------------------------------------------------

  await withTenantTransaction(TENANT_A, async (tx) => {
    await tx.platformTenant.upsert({
      where: {
        tenantId: TENANT_A,
      },
      create: {
        tenantId: TENANT_A,
        tenantCode: "RLS-RUNTIME-A",
        tenantType: "EDIR",
        name: "RLS Runtime Tenant A",
      },
      update: {
        name: "RLS Runtime Tenant A",
      },
    });

    await tx.platformPerson.deleteMany({
      where: {
        tenantId: TENANT_A,
        displayName: "RLS Runtime Person A",
      },
    });

    await tx.platformPerson.create({
      data: {
        tenantId: TENANT_A,
        givenName: "RLS",
        displayName: "RLS Runtime Person A",
      },
    });
  });

  await withTenantTransaction(TENANT_B, async (tx) => {
    await tx.platformTenant.upsert({
      where: {
        tenantId: TENANT_B,
      },
      create: {
        tenantId: TENANT_B,
        tenantCode: "RLS-RUNTIME-B",
        tenantType: "EDIR",
        name: "RLS Runtime Tenant B",
      },
      update: {
        name: "RLS Runtime Tenant B",
      },
    });

    await tx.platformPerson.deleteMany({
      where: {
        tenantId: TENANT_B,
        displayName: "RLS Runtime Person B",
      },
    });

    await tx.platformPerson.create({
      data: {
        tenantId: TENANT_B,
        givenName: "RLS",
        displayName: "RLS Runtime Person B",
      },
    });
  });

  console.log("[PASS] Tenant A and Tenant B test rows created.");

  // ----------------------------------------------------------
  // D. Tenant A sees A and not B
  // ----------------------------------------------------------

  await withTenantTransaction(TENANT_A, async (tx) => {
    const visible = await tx.platformPerson.findMany({
      where: {
        displayName: {
          startsWith: "RLS Runtime Person",
        },
      },
      select: {
        tenantId: true,
        displayName: true,
      },
    });

    assert(
      visible.some((row) => row.tenantId === TENANT_A),
      "Tenant A cannot see its own row.",
    );

    assert(
      !visible.some((row) => row.tenantId === TENANT_B),
      "Tenant A can see Tenant B row.",
    );
  });

  console.log("[PASS] Tenant A sees A and cannot see B.");

  // ----------------------------------------------------------
  // E. Tenant B sees B and not A
  // ----------------------------------------------------------

  await withTenantTransaction(TENANT_B, async (tx) => {
    const visible = await tx.platformPerson.findMany({
      where: {
        displayName: {
          startsWith: "RLS Runtime Person",
        },
      },
      select: {
        tenantId: true,
        displayName: true,
      },
    });

    assert(
      visible.some((row) => row.tenantId === TENANT_B),
      "Tenant B cannot see its own row.",
    );

    assert(
      !visible.some((row) => row.tenantId === TENANT_A),
      "Tenant B can see Tenant A row.",
    );
  });

  console.log("[PASS] Tenant B sees B and cannot see A.");

  // ----------------------------------------------------------
  // F. Context must disappear after transaction
  // ----------------------------------------------------------

  const afterTransaction = await prisma.platformPerson.findMany({
    where: {
      displayName: {
        startsWith: "RLS Runtime Person",
      },
    },
  });

  assert(
    afterTransaction.length === 0,
    "Tenant context leaked outside the transaction.",
  );

  console.log("[PASS] Tenant context does not leak after transaction.");

  // ----------------------------------------------------------
  // G. Cross-tenant insert must be rejected
  // ----------------------------------------------------------

  let crossTenantRejected = false;

  try {
    await withTenantTransaction(TENANT_A, async (tx) => {
      await tx.platformPerson.create({
        data: {
          tenantId: TENANT_B,
          givenName: "Illegal",
          displayName: "ILLEGAL CROSS TENANT ROW",
        },
      });
    });
  } catch {
    crossTenantRejected = true;
  }

  assert(
    crossTenantRejected,
    "Cross-tenant insert was not rejected by RLS.",
  );

  console.log("[PASS] Cross-tenant insert rejected.");

  // ----------------------------------------------------------
  // H. Clean test data using each tenant's own context
  // ----------------------------------------------------------

  await withTenantTransaction(TENANT_A, async (tx) => {
    await tx.platformPerson.deleteMany({
      where: {
        displayName: "RLS Runtime Person A",
      },
    });
  });

  await withTenantTransaction(TENANT_B, async (tx) => {
    await tx.platformPerson.deleteMany({
      where: {
        displayName: "RLS Runtime Person B",
      },
    });
  });

  console.log("[PASS] Runtime verification data cleaned.");
  console.log("");
  console.log("BIQUEDIR PRISMA / RLS RUNTIME VERIFICATION PASS");
}

main()
  .catch((error) => {
    console.error("");
    console.error("BIQUEDIR PRISMA / RLS RUNTIME VERIFICATION FAILED");
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
