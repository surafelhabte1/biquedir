import { auth } from "../src/authentication/index.ts";
import { prisma, disconnectDatabase } from "@biquedir/database";

const TEST_EMAIL = "stage22-auth-proof@biquedir.test";
const TEST_PASSWORD = "Biquedir-Stage22-Proof-2026!";
const TEST_NAME = "Stage 22 Auth Proof";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function main(): Promise<void> {
  console.log("\n=== Better Auth Persistence Verification ===");

  const roleRows = await prisma.$queryRaw<Array<{ current_user: string }>>`
    SELECT current_user
  `;

  const role = roleRows[0];
  assert(role, "Could not determine PostgreSQL role.");
  assert(
    role.current_user === "biquedir_app",
    `Expected biquedir_app but connected as ${role.current_user}`,
  );

  console.log("[PASS] Better Auth database connection uses biquedir_app.");

  const existing = await prisma.authUser.findUnique({
    where: { email: TEST_EMAIL },
  });

  if (existing) {
    await prisma.authUser.delete({
      where: { id: existing.id },
    });
  }

  const signUp = await auth.api.signUpEmail({
    body: {
      name: TEST_NAME,
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    },
  });

  assert(signUp.user, "Better Auth sign-up did not return a user.");
  assert(signUp.user.email === TEST_EMAIL, "Returned user email mismatch.");

  console.log(`[PASS] Better Auth sign-up created user ${signUp.user.id}.`);

  const persistedUser = await prisma.authUser.findUnique({
    where: { email: TEST_EMAIL },
  });

  assert(persistedUser, "Better Auth user was not persisted.");
  assert(persistedUser.id === signUp.user.id, "Persisted user ID mismatch.");

  console.log("[PASS] auth.user persistence verified.");

  const accounts = await prisma.authAccount.findMany({
    where: { userId: persistedUser.id },
  });

  assert(accounts.length >= 1, "Credential account was not persisted.");
  assert(
    accounts.some((account) => account.password !== null),
    "No credential account contains a password hash.",
  );

  console.log("[PASS] Better Auth credential account persistence verified.");

  const signIn = await auth.api.signInEmail({
    body: {
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    },
  });

  assert(signIn.user, "Better Auth sign-in did not return a user.");
  assert(signIn.user.id === persistedUser.id, "Sign-in returned wrong user.");

  console.log("[PASS] Better Auth credential sign-in verified.");

  const sessions = await prisma.authSession.findMany({
    where: { userId: persistedUser.id },
  });

  assert(sessions.length >= 1, "Better Auth session was not persisted.");

  console.log("[PASS] Better Auth session persistence verified.");

  const platformIdentity = await prisma.platformUserAccount.findUnique({
    where: { authUserId: persistedUser.id },
  });

  assert(
    platformIdentity === null,
    "Authentication unexpectedly auto-created a BIQUEDIR PlatformUserAccount.",
  );

  console.log(
    "[PASS] Authentication does not automatically create BIQUEDIR business identity.",
  );

  await prisma.authUser.delete({
    where: { id: persistedUser.id },
  });

  const userAfterCleanup = await prisma.authUser.findUnique({
    where: { email: TEST_EMAIL },
  });

  const accountsAfterCleanup = await prisma.authAccount.count({
    where: { userId: persistedUser.id },
  });

  const sessionsAfterCleanup = await prisma.authSession.count({
    where: { userId: persistedUser.id },
  });

  assert(userAfterCleanup === null, "Auth user cleanup failed.");
  assert(accountsAfterCleanup === 0, "Auth account cascade cleanup failed.");
  assert(sessionsAfterCleanup === 0, "Auth session cascade cleanup failed.");

  console.log("[PASS] Better Auth cascade cleanup verified.");
  console.log("\nBIQUEDIR BETTER AUTH PERSISTENCE VERIFICATION PASS");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
