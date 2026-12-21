import { expo } from "@better-auth/expo";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { username } from "better-auth/plugins";
import { prisma, setPlatformUserContext } from "@biquedir/database";

const ethiopianPhone = /^(?:09|07)[0-9]{8}$|^\+251[79][0-9]{8}$/;
const normalizePhoneUsername = (value: string) => {
  const digits = value.replace(/\D/g, "");
  return digits.startsWith("0") ? `251${digits.slice(1)}` : digits;
};

const apiOrigin = process.env.API_ORIGIN;
const webOrigin = process.env.WEB_ORIGIN;
const isDevelopment = (process.env.NODE_ENV ?? "development") === "development";
function validateOrigin(
  name: string,
  value: string | undefined,
): asserts value is string {
  if (!value) throw new Error(`${name} must be configured.`);
  const parsed = new URL(value);
  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.origin !== value ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error(
      `${name} must be an HTTP(S) origin without credentials or a path.`,
    );
  }
}
validateOrigin("API_ORIGIN", apiOrigin);
validateOrigin("WEB_ORIGIN", webOrigin);

/**
 * BIQUEDIR authentication foundation.
 *
 * Better Auth owns authentication mechanics:
 * - authentication identities
 * - credentials/accounts
 * - sessions
 * - verification records
 *
 * It does NOT own:
 * - BIQUEDIR tenants
 * - TenantAccess
 * - Person
 * - product access
 * - business roles/permissions
 * - tenant authorization
 * - PostgreSQL tenant RLS
 *
 * UUIDs are used for Better Auth persistence so authentication
 * infrastructure follows BIQUEDIR's PostgreSQL identifier convention.
 */
/** A head who has died and has a successor: the household now signs in with the successor's account. */
const formerHouseholdHead = () =>
  new APIError("FORBIDDEN", {
    code: "FORMER_HOUSEHOLD_HEAD",
    message:
      "This household now has a new head. Sign in with the successor's account.",
  });

async function passwordSetupRequired(phone: string) {
  const matches = await prisma.$queryRaw<Array<{ userId: string | null }>>`
    SELECT platform.credential_setup_user_by_phone(${phone}) AS "userId"
  `;
  const userId = matches[0]?.userId;
  if (!userId) return false;

  return prisma.$transaction(async (tx) => {
    await setPlatformUserContext(tx, userId);
    const account = await tx.platformUserAccount.findFirst({
      where: { userId, accountStatus: "ACTIVE" },
      select: { authUserId: true },
    });
    if (!account) return false;

    const productAccess = await tx.platformTenantAccess.findFirst({
      where: {
        userId,
        accessStatus: "ACTIVE",
        tenantRef: {
          tenantType: { in: ["EDIR", "EQUB"] },
          lifecycleStatus: "ACTIVE",
        },
      },
      select: { tenantAccessId: true },
    });
    if (!productAccess) return false;
    if (!account.authUserId) return true;

    const credential = await tx.authAccount.findFirst({
      where: { userId: account.authUserId, providerId: "credential" },
      select: { password: true },
    });
    return !credential?.password;
  });
}

export const auth = betterAuth({
  baseURL: apiOrigin,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [
    webOrigin,
    "biquedir://",
    ...(isDevelopment ? ["exp://**"] : []),
  ],
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  user: {
    modelName: "AuthUser",
  },

  session: {
    modelName: "AuthSession",
    // Validate the session from a short-lived signed cookie instead of querying the
    // database on every request. A page that fans out to several API calls then costs
    // at most one session DB read per minute instead of one per call. The cookie is
    // signed with BETTER_AUTH_SECRET so it cannot be forged; the trade-off is that a
    // revoked session keeps working for up to maxAge seconds.
    cookieCache: {
      enabled: true,
      maxAge: 60,
    },
  },

  account: {
    modelName: "AuthAccount",
  },

  verification: {
    modelName: "AuthVerification",
  },

  emailAndPassword: {
    enabled: true,
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-in/email") {
        const email = (ctx.body as { email?: unknown }).email;
        if (typeof email !== "string") return;
        const former = await prisma.$queryRaw<{ blocked: boolean }[]>`
          SELECT platform.is_former_household_head(u.id) AS blocked FROM auth."user" u WHERE lower(u.email) = lower(${email}) LIMIT 1
        `;
        if (former[0]?.blocked) throw formerHouseholdHead();
        return;
      }
      if (ctx.path !== "/sign-in/username") return;
      const body = ctx.body as { username?: unknown };
      const submitted = body.username;
      if (typeof submitted !== "string") return;
      const aliasUsername = normalizePhoneUsername(submitted);
      const aliases = await prisma.$queryRaw<{ username: string | null }[]>`
        SELECT u.username
          FROM auth.login_identifier_alias a
          JOIN auth."user" u ON u.id = a.auth_user_id
         WHERE a.alias_username = ${aliasUsername}
         LIMIT 1
      `;
      const canonicalUsername = aliases[0]?.username;
      if (canonicalUsername)
        body.username = canonicalUsername.startsWith("251")
          ? `+${canonicalUsername}`
          : canonicalUsername;
      const former = await prisma.$queryRaw<{ blocked: boolean }[]>`
        SELECT platform.is_former_household_head(u.id) AS blocked FROM auth."user" u WHERE u.username = ${canonicalUsername ?? aliasUsername} LIMIT 1
      `;
      if (former[0]?.blocked) throw formerHouseholdHead();
      if (await passwordSetupRequired(canonicalUsername ?? aliasUsername))
        throw new APIError("FORBIDDEN", {
          code: "PASSWORD_SETUP_REQUIRED",
          message: "Verify your phone number and set up a password before signing in.",
        });
      // A household waiting for its successor to verify the new phone cannot sign in
      // with a password until the number is confirmed by SMS code.
      const pending = await prisma.$queryRaw<{ id: string }[]>`
        SELECT v.id
          FROM auth."user" u
          JOIN auth.verification v ON v.identifier = 'successor-verification:' || u.id::text AND v.value = 'REQUIRED'
         WHERE u.username = ${canonicalUsername ?? aliasUsername}
         LIMIT 1
      `;
      if (pending.length)
        throw new APIError("FORBIDDEN", {
          code: "SUCCESSOR_VERIFICATION_REQUIRED",
          message:
            "Verify this phone number with an SMS code before signing in.",
        });
    }),
  },
  plugins: [
    expo() as unknown as BetterAuthPlugin,
    username({
      minUsernameLength: 10,
      maxUsernameLength: 13,
      immutableUsername: true,
      usernameValidator: (value) => ethiopianPhone.test(value),
      usernameNormalization: normalizePhoneUsername,
    }),
  ],

  advanced: {
    database: {
      generateId: "uuid",
    },
  },
});
