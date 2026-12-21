import type { Prisma } from "@biquedir/database";
import { readTemplateContent, renderInAppTemplateText, upgradeLegacyTemplate } from "./notification-template.catalog.js";

/** Event types that create in-app notifications. */
export type InAppEventType =
  // Announcements that also go out by SMS
  | "EDIR_TIRUMBA_REPORTED"
  | "EDIR_CONTRIBUTION_DUE_REMINDER"
  | "EDIR_MEETING_SCHEDULED"
  // Payments and fees
  | "EDIR_PAYMENT_REQUEST_SUBMITTED"
  | "EDIR_PAYMENT_REQUEST_APPROVED"
  | "EDIR_PAYMENT_REQUEST_REJECTED"
  | "EDIR_PAYMENT_RECORDED"
  | "EDIR_PENALTY_FEE_ASSIGNED"
  | "EDIR_PENALTY_FEE_REMOVED"
  // Family register
  | "EDIR_FAMILY_REQUEST_SUBMITTED"
  | "EDIR_FAMILY_REQUEST_APPROVED"
  | "EDIR_FAMILY_REQUEST_REJECTED"
  // Events and support
  | "EDIR_DEATH_REPORTED_BY_MEMBER"
  | "EDIR_DEATH_REPORT_CONFIRMED"
  | "EDIR_DEATH_REPORT_REJECTED"
  | "EDIR_SUPPORT_APPROVED"
  | "EDIR_SUPPORT_REJECTED"
  | "EDIR_SUPPORT_DELIVERED"
  | "EDIR_ACTIVITY_ASSIGNED"
  // EQUB
  | "EQUB_PAYMENT_REQUEST_SUBMITTED"
  | "EQUB_PAYMENT_REQUEST_APPROVED"
  | "EQUB_PAYMENT_REQUEST_REJECTED"
  | "EQUB_PAYMENT_RECORDED"
  | "EQUB_SUBSCRIPTION_INSTALLMENT_APPROVED"
  | "EQUB_SUBSCRIPTION_INSTALLMENT_REJECTED"
  | "EQUB_ROUND_OPENED"
  | "EQUB_PENALTY_ADDED"
  | "EQUB_PENALTY_WAIVED"
  | "EQUB_ROUND_MISSED"
  | "EQUB_YOU_WON"
  | "EQUB_WINNER_ANNOUNCED"
  | "EQUB_SIGNATURE_NEEDED"
  | "EQUB_PAYOUT_PAID"
  | "EQUB_TURN_SOLD"
  | "EQUB_TURN_BOUGHT"
  // Platform decisions shown to the organization
  | "EDIR_PLAN_UPDATED"
  | "EDIR_SUBSCRIPTION_PLAN_REJECTED"
  | "EDIR_CAPACITY_ADDON_APPROVED"
  | "EDIR_CAPACITY_ADDON_REJECTED"
  | "EQUB_SUBSCRIPTION_PLAN_UPDATED"
  | "EQUB_SUBSCRIPTION_PLAN_REJECTED"
  | "EQUB_CAPACITY_ADDON_APPROVED"
  | "EQUB_CAPACITY_ADDON_REJECTED"
  | "EQUB_CYCLE_REQUEST_APPROVED"
  | "EQUB_CYCLE_REQUEST_REJECTED"
  | "EQUB_NEXT_CYCLE_MEMBER_ADDED"
  | "EQUB_NEXT_CYCLE_MEMBER_REMOVED"
  // Platform support access (EDIR or EQUB officers)
  | "SUPPORT_ACCESS_REQUESTED"
  | "SUPPORT_ACCESS_ENDED"
  // Profile photos
  | "EDIR_PROFILE_PHOTO_REQUESTED"
  | "EDIR_PROFILE_PHOTO_APPROVED"
  | "EDIR_PROFILE_PHOTO_REJECTED"
  | "EQUB_PROFILE_PHOTO_REQUESTED"
  | "EQUB_PROFILE_PHOTO_APPROVED"
  | "EQUB_PROFILE_PHOTO_REJECTED";

/**
 * Records one in-app notification per recipient. It needs no phone number or SMS
 * allowance. The payload holds structured fields; the web app builds the text in
 * the reader's language.
 */
export async function createInAppNotifications(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    userIds: (string | null | undefined)[];
    eventType: InAppEventType;
    workspaceId: string;
    /** Defaults to EDIR. */
    sourceDomain?: "EDIR" | "EQUB";
    communicationEventId?: string | null;
    payload: Record<string, unknown>;
    now?: Date;
  },
) {
  const userIds = [...new Set(input.userIds.filter((id): id is string => !!id))];
  if (!userIds.length) return 0;
  let payload = input.payload;
  const template = await tx.platformNotificationTemplate.findUnique({ where: { templateCode: input.eventType } });
  if (template?.isActive && Array.isArray(template.channels) && template.channels.includes("IN_APP")) {
    const { content, variables } = upgradeLegacyTemplate(
      input.eventType,
      readTemplateContent(template.translations),
      Array.isArray(template.variables) ? template.variables.filter((item): item is string => typeof item === "string") : [],
    );
    const values: Record<string, unknown> = {
      ...input.payload,
      amount: input.payload.amount ?? input.payload.amountEtb,
      currency: input.payload.currency ?? "ETB",
      rounds: Array.isArray(input.payload.rounds) ? input.payload.rounds.join(", ") : input.payload.rounds,
    };
    const templateText = renderInAppTemplateText(input.eventType, content, variables, values);
    if (templateText) payload = { ...input.payload, _templateText: templateText };
  }
  const result = await tx.commsInAppNotification.createMany({
    data: userIds.map((userId) => ({
      tenantId: input.tenantId,
      userId,
      communicationEventId: input.communicationEventId ?? null,
      sourceDomain: input.sourceDomain ?? "EDIR",
      workspaceId: input.workspaceId,
      eventType: input.eventType,
      payload: payload as Prisma.InputJsonValue,
      ...(input.now ? { createdAt: input.now } : {}),
    })),
  });
  return result.count;
}

const OFFICER_ROLES = ["CHAIRPERSON", "SECRETARY", "COLLECTOR"];

/**
 * Active officers of an EDIR (optionally minus the actor). Officers can hold the role
 * on their EDIR membership, or through a platform role assignment that is scoped to
 * this EDIR or to the whole organization (the registering Secretary often has only
 * the latter), so both sources are combined.
 */
export async function edirOfficerUserIds(tx: Prisma.TransactionClient, tenantId: string, workspaceId: string, exceptUserId?: string | null, now = new Date()) {
  const [memberships, assignments] = await Promise.all([
    tx.edirMembership.findMany({
      // Original heads only here: a successor who is appointed an officer is found through
      // their officer role assignment below (an office never passes with the household).
      where: { tenantId, edirWorkspaceId: workspaceId, currentStatus: "ACTIVE", currentHeadUserId: null, memberRole: { in: OFFICER_ROLES }, userRef: { is: { accountStatus: "ACTIVE" } } },
      select: { userId: true },
    }),
    tx.platformRoleAssignment.findMany({
      where: {
        tenantId,
        effectiveFrom: { lte: now },
        AND: [
          { OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
          { OR: [{ resourceId: workspaceId }, { resourceId: null }] },
          { OR: [{ domainScope: "EDIR" }, { domainScope: null }] },
        ],
        roleRef: { roleCode: { in: [...OFFICER_ROLES, "TENANT_ADMIN"] }, status: "ACTIVE" },
        userRef: { is: { accountStatus: "ACTIVE" } },
      },
      select: { userId: true },
    }),
  ]);
  const ids = new Set([...memberships, ...assignments].map(({ userId }) => userId).filter((userId): userId is string => !!userId));
  if (exceptUserId) ids.delete(exceptUserId);
  return [...ids];
}

/** The account that signs in for a membership: the household's current head (a successor, once one is named). */
export async function membershipUserId(tx: Prisma.TransactionClient, tenantId: string, membershipId: string | null | undefined) {
  if (!membershipId) return null;
  const row = await tx.edirMembership.findFirst({ where: { tenantId, edirMembershipId: membershipId }, select: { userId: true, currentHeadUserId: true } });
  return row ? row.currentHeadUserId ?? row.userId : null;
}

export const personName = (person: { givenName?: string | null; fatherName?: string | null; grandfatherName?: string | null } | null | undefined) =>
  person ? [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ") : "";

/**
 * Active officers of an EQUB workspace (Chairperson, Secretary, Collector, organization
 * admin), from role assignments scoped to this EQUB or to the whole organization.
 */
export async function equbOfficerUserIds(tx: Prisma.TransactionClient, tenantId: string, workspaceId: string, exceptUserId?: string | null, now = new Date()) {
  const rows = await tx.platformRoleAssignment.findMany({
    where: {
      tenantId,
      effectiveFrom: { lte: now },
      AND: [
        { OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
        { OR: [{ resourceId: workspaceId }, { resourceId: null }] },
        { OR: [{ domainScope: "EQUB" }, { domainScope: null }] },
      ],
      roleRef: { roleCode: { in: [...OFFICER_ROLES, "TENANT_ADMIN"] }, status: "ACTIVE" },
      userRef: { is: { accountStatus: "ACTIVE" } },
    },
    select: { userId: true },
  });
  const ids = new Set(rows.map(({ userId }) => userId).filter((userId): userId is string => !!userId));
  if (exceptUserId) ids.delete(exceptUserId);
  return [...ids];
}

/**
 * Everyone behind EQUB positions: the holder of each position plus its active co-holders
 * (shared positions). Without participationIds, every active position in the cycle.
 */
export async function equbParticipantUserIds(tx: Prisma.TransactionClient, tenantId: string, cycleId: string, participationIds?: string[]) {
  if (participationIds && !participationIds.length) return [];
  const positions = await tx.equbCycleParticipation.findMany({
    where: { tenantId, equbCycleId: cycleId, currentStatus: "ACTIVE", ...(participationIds ? { cycleParticipationId: { in: participationIds } } : {}) },
    select: { cycleParticipationId: true, userId: true },
  });
  const coHolders = positions.length ? await tx.equbPositionShareHolder.findMany({
    where: { tenantId, equbCycleId: cycleId, currentStatus: "ACTIVE", primaryParticipationId: { in: positions.map((row) => row.cycleParticipationId) } },
    select: { userId: true },
  }) : [];
  return [...new Set([...positions.map((row) => row.userId), ...coHolders.map((row) => row.userId)].filter((userId): userId is string => !!userId))];
}
