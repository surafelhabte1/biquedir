import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { username } from "better-auth/plugins";
import { prisma } from "@biquedir/database";

const ethiopianPhone = /^(?:09|07)[0-9]{8}$|^\+251[79][0-9]{8}$/;
const normalizePhoneUsername = (value: string) => {
  const digits = value.replace(/\D/g, "");
  return digits.startsWith("0") ? `251${digits.slice(1)}` : digits;
};

const webOrigin = process.env.BETTER_AUTH_TRUSTED_WEB_ORIGIN;
if (webOrigin) {
  const parsed = new URL(webOrigin);
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.origin !== webOrigin || parsed.username || parsed.password || webOrigin.includes("*")) {
    throw new Error("BETTER_AUTH_TRUSTED_WEB_ORIGIN must be an explicit HTTP(S) origin.");
  }
}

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
export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: webOrigin ? [webOrigin] : [],
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  user: {
    modelName: "AuthUser",
  },

  session: {
    modelName: "AuthSession",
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

  plugins: [username({
    minUsernameLength: 10,
    maxUsernameLength: 13,
    immutableUsername: true,
    usernameValidator: value => ethiopianPhone.test(value),
    usernameNormalization: normalizePhoneUsername,
  })],

  advanced: {
    database: {
      generateId: "uuid",
    },
  },
});
