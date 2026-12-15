import { ConflictException } from "@nestjs/common";
import type { TenantTransaction } from "@biquedir/database";

export type PhoneOwner = {
  userId: string;
  inTenant: boolean;
  name: string;
  hasSignIn: boolean;
  matchedOn: "PHONE" | "SIGN_IN" | "HOUSEHOLD_NUMBER" | "ALTERNATE_PHONE";
};

/** Who already uses this number anywhere on the platform (see platform.find_person_by_phone). */
export async function findPersonByPhone(tx: TenantTransaction, tenantId: string, phone: string): Promise<PhoneOwner | null> {
  const rows = await tx.$queryRaw<Array<{ user_id: string; in_tenant: boolean; given_name: string | null; father_name: string | null; grandfather_name: string | null; has_sign_in: boolean; matched_on: PhoneOwner["matchedOn"] }>>`
    SELECT user_id, in_tenant, given_name, father_name, grandfather_name, has_sign_in, matched_on
    FROM platform.find_person_by_phone(${phone}, ${tenantId}::uuid)
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    userId: row.user_id,
    inTenant: row.in_tenant,
    name: [row.given_name, row.father_name, row.grandfather_name].filter(Boolean).join(" ").replace(/\s+/g, " ").trim(),
    hasSignIn: row.has_sign_in,
    matchedOn: row.matched_on,
  };
}

/**
 * Decides who a phone number belongs to before it is given to `personUserId`.
 *
 * - FREE: nobody uses it.
 * - SAME: it is already this person's number.
 * - LINK: another person record uses it and the administrator confirmed (by
 *   sending `confirmedPersonId`) that it is the same human being; the caller
 *   should use that existing person instead of `personUserId`.
 *
 * Otherwise throws a 409 with code PHONE_BELONGS_TO_PERSON and the holder's name,
 * so the screen can ask "Is this the same person?".
 */
export async function resolvePhoneOwner(
  tx: TenantTransaction,
  tenantId: string,
  phone: string,
  personUserId: string | null,
  confirmedPersonId?: string | null,
): Promise<{ action: "FREE" } | { action: "SAME" } | { action: "LINK"; owner: PhoneOwner }> {
  const owner = await findPersonByPhone(tx, tenantId, phone);
  if (!owner) return { action: "FREE" };
  if (personUserId && owner.userId === personUserId) return { action: "SAME" };
  // A household's kept sign-in number belongs to that household's account; it
  // cannot be moved to anyone else.
  if (owner.matchedOn === "HOUSEHOLD_NUMBER")
    throw new ConflictException(`This phone number is kept as a sign-in number of ${owner.name || "another household"}. Use a different number.`);
  if (confirmedPersonId && confirmedPersonId === owner.userId) return { action: "LINK", owner };
  throw new ConflictException({
    code: "PHONE_BELONGS_TO_PERSON",
    message: owner.name
      ? `This phone number belongs to ${owner.name}. If this is the same person, confirm to use their existing record.`
      : "This phone number belongs to another person. If this is the same person, confirm to use their existing record.",
    personId: owner.userId,
    personName: owner.name,
    hasSignIn: owner.hasSignIn,
  });
}

/** Gives a person (found by phone, possibly in another organization) access to this organization. */
export async function ensureTenantAccess(tx: TenantTransaction, tenantId: string, userId: string, actor: string) {
  const access = await tx.platformTenantAccess.findFirst({ where: { tenantId, userId }, select: { tenantAccessId: true, accessStatus: true } });
  if (!access) await tx.platformTenantAccess.create({ data: { tenantId, userId, accessStatus: "ACTIVE", grantedByUserId: actor } });
  else if (access.accessStatus !== "ACTIVE") await tx.platformTenantAccess.update({ where: { tenantAccessId: access.tenantAccessId }, data: { accessStatus: "ACTIVE", effectiveTo: null } });
}

export const samePersonName = (left: string, right: string) =>
  left.replace(/\s+/g, " ").trim().toLocaleLowerCase() === right.replace(/\s+/g, " ").trim().toLocaleLowerCase();
