import type { Prisma } from "@biquedir/database";

/**
 * Which EDIR households a signed-in person belongs to.
 *
 * A household (edir.membership) keeps its original head in `userId`. After the
 * head dies, a successor becomes `currentHeadUserId` and signs in with their own
 * account. The former head's account can no longer sign in (sign-in is refused
 * with "This household now has a new head…", see platform.is_former_household_head).
 *
 * - `householdOf(user)`: households linked to the person (current head, or the
 *   former head's account).
 * - `householdHeadOf(user)`: households the person acts for (requests, payments,
 *   reports). Only the current head.
 */
export function householdOf(userId: string) {
  return { OR: [{ userId }, { currentHeadUserId: userId }] };
}

export function householdHeadOf(userId: string) {
  return { OR: [{ userId, currentHeadUserId: null }, { currentHeadUserId: userId }] };
}

/** The account that receives the household's messages: the current head. */
export function householdAccountId(row: { userId: string; currentHeadUserId: string | null }) {
  return row.currentHeadUserId ?? row.userId;
}

type HouseholdTx = Pick<Prisma.TransactionClient, "edirMembership">;
const contactSelect = { phone: true, accountStatus: true } as const;

/**
 * The current head of each matching household, with their phone: who receives the
 * household's SMS and in-app messages. Heads whose account is not active are left out.
 */
export async function householdHeadContacts(tx: HouseholdTx, where: Prisma.EdirMembershipWhereInput) {
  const rows = await tx.edirMembership.findMany({
    where,
    select: { edirMembershipId: true, userId: true, currentHeadUserId: true, userRef: { select: contactSelect }, currentHeadUserRef: { select: contactSelect } },
  });
  return rows.flatMap((row) => {
    const head = row.currentHeadUserId ? row.currentHeadUserRef : row.userRef;
    if (!head || head.accountStatus !== "ACTIVE") return [];
    return [{ membershipId: row.edirMembershipId, userId: householdAccountId(row), phone: head.phone }];
  });
}
