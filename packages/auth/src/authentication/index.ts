import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "@biquedir/database";

const apiOrigin = process.env.API_ORIGIN;
const webOrigin = process.env.WEB_ORIGIN;
function validateOrigin(name: string, value: string | undefined): asserts value is string {
  if (!value) throw new Error(`${name} must be configured.`);
  const parsed = new URL(value);
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.origin !== value || parsed.username || parsed.password) {
    throw new Error(`${name} must be an HTTP(S) origin without credentials or a path.`);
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
export const auth = betterAuth({
  baseURL: apiOrigin,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [webOrigin],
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

  advanced: {
    database: {
      generateId: "uuid",
    },
  },
});
