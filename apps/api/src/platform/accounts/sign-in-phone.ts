import { ConflictException } from "@nestjs/common";
import type { TenantTransaction } from "@biquedir/database";

/**
 * Refuse a phone number another person already uses, naming that person so the
 * administrator can correct the right record.
 */
export async function throwPhoneInUse(tx: TenantTransaction, holder: { userId?: string | null; authUserId?: string | null }): Promise<never> {
  const person = holder.userId || holder.authUserId
    ? await tx.platformUserAccount.findFirst({
        where: holder.userId ? { userId: holder.userId } : { authUserId: holder.authUserId! },
        select: { givenName: true, fatherName: true, grandfatherName: true },
      })
    : null;
  const name = person ? [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ").trim() : "";
  throw new ConflictException(name
    ? `This phone number is already used by ${name}. Check that person's record or use a different number.`
    : "That phone number is already used by another account.");
}

/** Sign-in username for an Ethiopian phone number (2519XXXXXXXX), or null. */
export const phoneAlias = (value: string | null | undefined) =>
  typeof value === "string" && /^(?:\+251[79]\d{8}|0[79]\d{8})$/.test(value.trim())
    ? value.trim().replace(/\D/g, "").replace(/^0/, "251")
    : null;

export const phoneComparisonKey = (value: string | null | undefined) => {
  const alias = phoneAlias(value);
  if (alias) return alias;
  if (value == null) return null;
  return value.replace(/\D/g, "") || value.trim();
};

/**
 * After a sign-in phone changes, the account's password stops working and open
 * sessions end. Sign-in stays blocked until the person proves the new number by
 * SMS code and sets a new password (credential setup removes the marker).
 */
export async function requirePhoneVerification(tx: TenantTransaction, authUserId: string) {
  await tx.authAccount.updateMany({ where: { userId: authUserId, providerId: "credential" }, data: { password: null } });
  await tx.authSession.deleteMany({ where: { userId: authUserId } });
  const identifier = `successor-verification:${authUserId}`;
  await tx.authVerification.deleteMany({ where: { identifier } });
  await tx.authVerification.create({ data: { identifier, value: "REQUIRED", expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) } });
}

/**
 * An administrator changed a person's main phone (EDIR member edit or EQUB
 * participant edit). The new number becomes the sign-in number, the old main
 * number stops signing in (a household's original numbers are kept), and the
 * person must verify the new number by OTP before signing in again.
 * The caller writes the `phone` field itself.
 */
export async function changeSignInPhone(tx: TenantTransaction, tenantId: string, userId: string, phone: string) {
  const newUsername = phoneAlias(phone);
  const account = await tx.platformUserAccount.findUnique({
    where: { userId },
    select: { authUserId: true, loginIdentifier: true, phone: true },
  });
  if (!account || !newUsername) return { verificationRequired: false };
  const oldUsernames = [...new Set([phoneAlias(account.phone), phoneAlias(account.loginIdentifier)].filter((item): item is string => !!item))];
  if (oldUsernames.length && oldUsernames.every((item) => item === newUsername)) return { verificationRequired: false };

  const variants = [`+${newUsername}`, `0${newUsername.slice(3)}`];
  const owner = await tx.platformUserAccount.findFirst({
    where: { userId: { not: userId }, OR: [{ phone: { in: variants } }, { alternatePhone: { in: variants } }, { loginIdentifier: { in: variants } }] },
    select: { userId: true },
  });
  if (owner) await throwPhoneInUse(tx, { userId: owner.userId });
  const usernameOwner = await tx.authUser.findFirst({
    where: { username: newUsername, ...(account.authUserId ? { id: { not: account.authUserId } } : {}) },
    select: { id: true },
  });
  if (usernameOwner) await throwPhoneInUse(tx, { authUserId: usernameOwner.id });
  const aliasOwner = await tx.$queryRaw<{ authUserId: string }[]>`SELECT auth_user_id AS "authUserId" FROM auth.login_identifier_alias WHERE alias_username=${newUsername}`;
  if (aliasOwner[0] && aliasOwner[0].authUserId !== account.authUserId) await throwPhoneInUse(tx, { authUserId: aliasOwner[0].authUserId });

  if (!account.authUserId) {
    if (account.loginIdentifier) await tx.platformUserAccount.update({ where: { userId }, data: { loginIdentifier: `+${newUsername}` } });
    return { verificationRequired: false };
  }
  // A household's original numbers (before its first successor) keep signing in.
  const originals = await tx.edirHouseholdHeadSuccession.findMany({
    where: { tenantId, membershipRef: { userId } },
    select: { previousPhone: true },
  });
  const keep = new Set(originals.map((item) => phoneAlias(item.previousPhone)).filter((item): item is string => !!item));
  for (const username of oldUsernames) {
    if (username === newUsername) continue;
    if (keep.has(username)) {
      await tx.$executeRaw`INSERT INTO auth.login_identifier_alias (alias_username, auth_user_id) VALUES (${username}, ${account.authUserId}::uuid) ON CONFLICT (alias_username) DO NOTHING`;
      continue;
    }
    await tx.$executeRaw`DELETE FROM auth.login_identifier_alias WHERE alias_username=${username} AND auth_user_id=${account.authUserId}::uuid`;
  }
  await tx.$executeRaw`DELETE FROM auth.login_identifier_alias WHERE alias_username=${newUsername} AND auth_user_id=${account.authUserId}::uuid`;
  await tx.authUser.update({ where: { id: account.authUserId }, data: { username: newUsername, displayUsername: `+${newUsername}` } });
  await tx.platformUserAccount.update({ where: { userId }, data: { loginIdentifier: `+${newUsername}` } });
  await requirePhoneVerification(tx, account.authUserId);
  return { verificationRequired: true };
}
