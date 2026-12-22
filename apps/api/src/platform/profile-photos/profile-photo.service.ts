import { randomUUID } from "node:crypto";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  PayloadTooLargeException,
  UnauthorizedException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import { auth } from "@biquedir/auth";
import {
  withAuthUserTransaction,
  withPlatformUserDiscoveryTransaction,
  withPlatformUserTransaction,
  withTenantTransaction,
  type TenantTransaction,
} from "@biquedir/database";
import { SharedValidation } from "@biquedir/validation";
import { audit, edirOperation } from "../../edir/workspace/edir-operation.js";
import { createInAppNotifications, edirOfficerUserIds, equbOfficerUserIds } from "../notifications/in-app.js";
import { householdAccountId, householdHeadOf } from "../../edir/household-access.js";

/** Minimal shape of a multer upload. */
export type PhotoFilePart = { originalname: string; mimetype: string; size: number; buffer: Buffer };

export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function storageRoot() {
  return resolve(process.env.FILE_STORAGE_DIR ?? join(process.cwd(), "storage"));
}

/** The absolute path for a stored key, never outside the storage root. */
export async function photoPath(objectKey: string) {
  const root = storageRoot();
  const path = resolve(root, objectKey);
  if (path === root || !path.startsWith(root + sep)) throw new NotFoundException();
  if (!(await stat(path).catch(() => null))) throw new NotFoundException();
  return path;
}

function assertPhoto(file: PhotoFilePart | undefined) {
  if (!file) throw new BadRequestException("Choose a photo to upload.");
  const extension = PHOTO_TYPES[file.mimetype];
  if (!extension) throw new UnsupportedMediaTypeException("Upload a JPEG, PNG or WebP photo.");
  if (file.size > MAX_PHOTO_BYTES) throw new PayloadTooLargeException("The photo must be 3 MB or smaller.");
  return extension;
}

async function storePhoto(userId: string, file: PhotoFilePart) {
  const extension = assertPhoto(file);
  const objectKey = `profile-photos/${userId}/${randomUUID()}.${extension}`;
  await mkdir(join(storageRoot(), "profile-photos", userId), { recursive: true });
  await writeFile(join(storageRoot(), objectKey), file.buffer);
  return objectKey;
}

function fullName(user: { givenName: string; fatherName: string | null; grandfatherName: string | null }) {
  return [user.givenName, user.fatherName, user.grandfatherName].filter(Boolean).join(" ");
}

async function signedInUser(headers: Headers) {
  const session = await auth.api.getSession({ headers });
  const authUserId = session?.user?.id;
  if (!authUserId) throw new UnauthorizedException();
  const account = await withAuthUserTransaction(authUserId, (tx) =>
    tx.platformUserAccount.findUnique({ where: { authUserId }, select: { userId: true, accountStatus: true } }));
  if (!account || account.accountStatus !== "ACTIVE") throw new ForbiddenException();
  return account.userId;
}

/** Organizations the user can currently open. */
async function userTenantIds(userId: string, now = new Date()) {
  const rows = await withPlatformUserDiscoveryTransaction(userId, (tx) => tx.platformTenantAccess.findMany({
    where: { userId, accessStatus: "ACTIVE", effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }], tenantRef: { lifecycleStatus: "ACTIVE" } },
    select: { tenantId: true },
  }));
  return [...new Set(rows.map((row) => row.tenantId))];
}

/**
 * The active EDIR households the user heads, across all organizations: their own, or one
 * they took over as successor. Former heads remain signed in but cannot act for
 * the household.
 */
async function edirMemberships(userId: string) {
  const tenants = await userTenantIds(userId);
  const perTenant = await Promise.all(tenants.map((tenantId) => withTenantTransaction(tenantId, (tx) => tx.edirMembership.findMany({
    where: { tenantId, ...householdHeadOf(userId), currentStatus: "ACTIVE", edirWorkspaceRef: { status: "ACTIVE" } },
    select: { tenantId: true, edirWorkspaceId: true, edirMembershipId: true },
  }))));
  return perTenant.flat();
}

/** EQUB cycles that still run (members can still be asked about their photo). */
const OPEN_EQUB_CYCLE = { notIn: ["CLOSED", "COMPLETED", "CANCELLED", "ARCHIVED"] };

/**
 * The EQUBs the user is an active member of, across all organizations: as the holder of a
 * position or as a co-holder of a shared one, in a cycle that is still running.
 * One entry per EQUB workspace.
 */
async function equbMemberships(userId: string) {
  const tenants = await userTenantIds(userId);
  const perTenant = await Promise.all(tenants.map((tenantId) => withTenantTransaction(tenantId, async (tx) => {
    const cycleOpen = { is: { lifecycleStatus: OPEN_EQUB_CYCLE, equbWorkspaceRef: { is: { status: "ACTIVE" } } } };
    const [held, shared] = await Promise.all([
      tx.equbCycleParticipation.findMany({
        where: { tenantId, userId, currentStatus: "ACTIVE", equbCycleRef: cycleOpen },
        select: { equbCycleId: true, equbCycleRef: { select: { equbWorkspaceId: true } } },
      }),
      tx.equbPositionShareHolder.findMany({
        where: { tenantId, userId, currentStatus: "ACTIVE", primaryRef: { is: { currentStatus: "ACTIVE" } }, equbCycleRef: cycleOpen },
        select: { equbCycleId: true, equbCycleRef: { select: { equbWorkspaceId: true } } },
      }),
    ]);
    const byWorkspace = new Map<string, { tenantId: string; equbWorkspaceId: string; cycleId: string }>();
    for (const row of [...held, ...shared]) {
      const workspaceId = row.equbCycleRef.equbWorkspaceId;
      if (!byWorkspace.has(workspaceId)) byWorkspace.set(workspaceId, { tenantId, equbWorkspaceId: workspaceId, cycleId: row.equbCycleId });
    }
    return [...byWorkspace.values()];
  })));
  return perTenant.flat();
}

/** Active members of an EQUB workspace among userIds (holders and co-holders in running cycles). */
async function equbMembersOf(tx: TenantTransaction, tenantId: string, workspaceId: string, userIds: string[]) {
  if (!userIds.length) return new Map<string, { cycleId: string }>();
  const cycleOpen = { is: { equbWorkspaceId: workspaceId, lifecycleStatus: OPEN_EQUB_CYCLE } };
  const [held, shared] = await Promise.all([
    tx.equbCycleParticipation.findMany({
      where: { tenantId, userId: { in: userIds }, currentStatus: "ACTIVE", equbCycleRef: cycleOpen },
      select: { userId: true, equbCycleId: true },
    }),
    tx.equbPositionShareHolder.findMany({
      where: { tenantId, userId: { in: userIds }, currentStatus: "ACTIVE", primaryRef: { is: { currentStatus: "ACTIVE" } }, equbCycleRef: cycleOpen },
      select: { userId: true, equbCycleId: true },
    }),
  ]);
  const members = new Map<string, { cycleId: string }>();
  for (const row of [...held, ...shared]) if (row.userId && !members.has(row.userId)) members.set(row.userId, { cycleId: row.equbCycleId });
  return members;
}

type RequestRow = { requestId: string; status: string; submittedAt: Date; reviewedAt: Date | null; reviewNote: string | null };
const requestView = (row: RequestRow | null) => row && {
  requestId: row.requestId,
  status: row.status,
  submittedAt: row.submittedAt.toISOString(),
  reviewedAt: row.reviewedAt?.toISOString() ?? null,
  reviewNote: row.reviewNote,
};
const requestSelect = { requestId: true, status: true, submittedAt: true, reviewedAt: true, reviewNote: true } as const;

export class ProfilePhotoService {
  // ---------------------------------------------------------------- the signed-in person

  async me(headers: Headers) {
    const userId = await signedInUser(headers);
    const [account, request] = await withPlatformUserDiscoveryTransaction(userId, async (tx) => [
      await tx.platformUserAccount.findUnique({ where: { userId }, select: { profilePhotoUpdatedAt: true } }),
      await tx.platformProfilePhotoRequest.findFirst({ where: { userId, status: { not: "CANCELLED" } }, orderBy: { submittedAt: "desc" }, select: requestSelect }),
    ] as const);
    const [memberships, equbs] = await Promise.all([edirMemberships(userId), equbMemberships(userId)]);
    return {
      userId,
      photoUpdatedAt: account?.profilePhotoUpdatedAt?.toISOString() ?? null,
      // Only a decision newer than the current photo is still worth showing.
      request: requestView(request),
      canRequest: memberships.length > 0 || equbs.length > 0,
    };
  }

  async requestPhoto(headers: Headers, file: PhotoFilePart | undefined) {
    const userId = await signedInUser(headers);
    assertPhoto(file);
    const [memberships, equbs] = await Promise.all([edirMemberships(userId), equbMemberships(userId)]);
    if (!memberships.length && !equbs.length) throw new ForbiddenException("Photo changes are approved by the officers of your EDIR or EQUB, and you are not an active member of one.");
    const objectKey = await storePhoto(userId, file!);
    const created = await withPlatformUserTransaction(userId, async (tx) => {
      // A new photo replaces a request that is still waiting.
      await tx.platformProfilePhotoRequest.updateMany({ where: { userId, status: "PENDING" }, data: { status: "CANCELLED" } });
      const account = await tx.platformUserAccount.findUniqueOrThrow({ where: { userId }, select: { givenName: true, fatherName: true, grandfatherName: true } });
      const row = await tx.platformProfilePhotoRequest.create({
        data: { userId, objectKey, mediaType: file!.mimetype, byteSize: file!.size },
        select: requestSelect,
      });
      return { row, memberName: fullName(account) };
    });
    // Tell the officers of every EDIR the person belongs to. Best effort: the request stands
    // even if one organization's notification fails.
    await Promise.all(memberships.map((membership) => withTenantTransaction(membership.tenantId, async (tx) => {
      const officers = await edirOfficerUserIds(tx, membership.tenantId, membership.edirWorkspaceId, userId);
      await createInAppNotifications(tx, {
        tenantId: membership.tenantId,
        workspaceId: membership.edirWorkspaceId,
        userIds: officers,
        eventType: "EDIR_PROFILE_PHOTO_REQUESTED",
        payload: { requestId: created.row.requestId, memberName: created.memberName, membershipId: membership.edirMembershipId },
      });
    }).catch((error) => console.error("Could not notify officers about a profile photo request", error))));
    await Promise.all(equbs.map((equb) => withTenantTransaction(equb.tenantId, async (tx) => {
      const officers = await equbOfficerUserIds(tx, equb.tenantId, equb.equbWorkspaceId, userId);
      await createInAppNotifications(tx, {
        tenantId: equb.tenantId,
        workspaceId: equb.equbWorkspaceId,
        userIds: officers,
        eventType: "EQUB_PROFILE_PHOTO_REQUESTED",
        payload: { requestId: created.row.requestId, memberName: created.memberName, cycleId: equb.cycleId },
      });
    }).catch((error) => console.error("Could not notify EQUB officers about a profile photo request", error))));
    return requestView(created.row);
  }

  async cancelRequest(headers: Headers) {
    const userId = await signedInUser(headers);
    const result = await withPlatformUserTransaction(userId, (tx) =>
      tx.platformProfilePhotoRequest.updateMany({ where: { userId, status: "PENDING" }, data: { status: "CANCELLED" } }));
    if (!result.count) throw new ConflictException("There is no photo request waiting for approval.");
    return { cancelled: true };
  }

  /** The photo in the signed-in person's own waiting request. */
  async myRequestImage(headers: Headers) {
    const userId = await signedInUser(headers);
    const request = await withPlatformUserDiscoveryTransaction(userId, (tx) =>
      tx.platformProfilePhotoRequest.findFirst({ where: { userId, status: "PENDING" }, select: { objectKey: true, mediaType: true } }));
    if (!request) throw new NotFoundException();
    return { path: await photoPath(request.objectKey), mediaType: request.mediaType };
  }

  /**
   * An approved photo. Visible to the person, to anyone who shares an organization with
   * them, and to platform administrators; nobody else learns it exists.
   */
  async userPhoto(headers: Headers, targetUserId: string) {
    if (!SharedValidation.UuidSchema.safeParse(targetUserId).success) throw new NotFoundException();
    const userId = await signedInUser(headers);
    const select = { profilePhotoKey: true, profilePhotoMediaType: true } as const;
    let photo: { profilePhotoKey: string | null; profilePhotoMediaType: string | null } | null = null;
    if (userId === targetUserId) {
      photo = await withPlatformUserDiscoveryTransaction(userId, (tx) => tx.platformUserAccount.findUnique({ where: { userId }, select }));
    } else {
      // Inside an organization's context the account is readable only if the person
      // belongs to that organization too.
      for (const tenantId of await userTenantIds(userId)) {
        photo = await withTenantTransaction(tenantId, (tx) => tx.platformUserAccount.findUnique({ where: { userId: targetUserId }, select }));
        if (photo) break;
      }
    }
    if (!photo?.profilePhotoKey) throw new NotFoundException();
    return { path: await photoPath(photo.profilePhotoKey), mediaType: photo.profilePhotoMediaType ?? "image/jpeg" };
  }

  // ---------------------------------------------------------------- EDIR officers

  /** Waiting photo requests from active members of this EDIR. */
  listForWorkspace(headers: Headers, tenantId: string, workspaceId: string) {
    return edirOperation(headers, tenantId, "EDIR_MEMBERSHIP_UPDATE", workspaceId, async (tx, actor, tenant) => {
      const pending = await tx.platformProfilePhotoRequest.findMany({
        where: { status: "PENDING" },
        orderBy: { submittedAt: "asc" },
        select: { requestId: true, userId: true, submittedAt: true },
      });
      if (!pending.length) return { requests: [] };
      const ids = pending.map((row) => row.userId);
      const person = { select: { givenName: true, fatherName: true, grandfatherName: true, profilePhotoUpdatedAt: true } } as const;
      const members = await tx.edirMembership.findMany({
        where: { tenantId: tenant, edirWorkspaceId: workspaceId, currentStatus: "ACTIVE", OR: [{ userId: { in: ids }, currentHeadUserId: null }, { currentHeadUserId: { in: ids } }] },
        select: { edirMembershipId: true, userId: true, currentHeadUserId: true, memberNumber: true, userRef: person, currentHeadUserRef: person },
      });
      // Keyed by the household's current head: a successor asks with their own account.
      const byUser = new Map(members.map((member) => [householdAccountId(member), member]));
      return {
        requests: pending.flatMap((row) => {
          const member = byUser.get(row.userId);
          if (!member) return [];
          const head = (member.currentHeadUserId ? member.currentHeadUserRef : member.userRef) ?? member.userRef;
          return [{
            requestId: row.requestId,
            userId: row.userId,
            membershipId: member.edirMembershipId,
            memberNumber: member.memberNumber,
            memberName: fullName(head),
            successor: Boolean(member.currentHeadUserId && member.currentHeadUserId !== member.userId),
            currentPhotoUpdatedAt: head.profilePhotoUpdatedAt?.toISOString() ?? null,
            submittedAt: row.submittedAt.toISOString(),
            ownRequest: row.userId === actor,
          }];
        }),
      };
    });
  }

  private async workspaceRequest(tx: TenantTransaction, tenantId: string, workspaceId: string, requestId: string) {
    if (!SharedValidation.UuidSchema.safeParse(requestId).success) throw new NotFoundException();
    const request = await tx.platformProfilePhotoRequest.findFirst({
      where: { requestId },
      select: { requestId: true, userId: true, status: true, objectKey: true, mediaType: true },
    });
    if (!request) throw new NotFoundException("Photo request not found.");
    const name = { select: { givenName: true, fatherName: true, grandfatherName: true } } as const;
    const household = await tx.edirMembership.findFirst({
      where: { tenantId, edirWorkspaceId: workspaceId, ...householdHeadOf(request.userId), currentStatus: "ACTIVE" },
      select: { edirMembershipId: true, currentHeadUserId: true, userRef: name, currentHeadUserRef: name },
    });
    if (!household) throw new NotFoundException("Photo request not found.");
    // The person who asked: the original head, or the successor now heading the household.
    const membership = { edirMembershipId: household.edirMembershipId, userRef: (household.currentHeadUserId ? household.currentHeadUserRef : null) ?? household.userRef };
    return { request, membership };
  }

  requestImage(headers: Headers, tenantId: string, workspaceId: string, requestId: string) {
    return edirOperation(headers, tenantId, "EDIR_MEMBERSHIP_UPDATE", workspaceId, async (tx, _actor, tenant) => {
      const { request } = await this.workspaceRequest(tx, tenant, workspaceId, requestId);
      return { path: await photoPath(request.objectKey), mediaType: request.mediaType };
    });
  }

  decide(headers: Headers, tenantId: string, workspaceId: string, requestId: string, decision: "APPROVED" | "REJECTED", body: unknown) {
    const note = body && typeof body === "object" && typeof (body as { note?: unknown }).note === "string" ? (body as { note: string }).note.trim().slice(0, 500) : "";
    return edirOperation(headers, tenantId, "EDIR_MEMBERSHIP_UPDATE", workspaceId, async (tx, actor, tenant, now) => {
      const { request, membership } = await this.workspaceRequest(tx, tenant, workspaceId, requestId);
      await ProfilePhotoService.applyDecision(tx, tenant, actor, request, decision, note, now);
      const memberName = fullName(membership.userRef);
      await audit(tx, tenant, actor, "EDIR_MEMBERSHIP", membership.edirMembershipId,
        decision === "APPROVED" ? "EDIR_PROFILE_PHOTO_APPROVED" : "EDIR_PROFILE_PHOTO_REJECTED",
        { memberName, requestId, ...(note ? { note } : {}) });
      await createInAppNotifications(tx, {
        tenantId: tenant,
        workspaceId,
        userIds: [request.userId],
        eventType: decision === "APPROVED" ? "EDIR_PROFILE_PHOTO_APPROVED" : "EDIR_PROFILE_PHOTO_REJECTED",
        payload: { requestId, ...(note ? { note } : {}) },
        now,
      });
      return { requestId, status: decision };
    });
  }

  /**
   * Records an officer's answer to a photo request. Only one organization's officers can
   * answer: the first decision wins. An officer cannot answer their own request.
   */
  private static async applyDecision(
    tx: TenantTransaction,
    tenant: string,
    actor: string,
    request: { requestId: string; userId: string; status: string; objectKey: string; mediaType: string },
    decision: "APPROVED" | "REJECTED",
    note: string,
    now: Date,
  ) {
    if (request.status !== "PENDING") throw new ConflictException("This photo request was already answered or withdrawn.");
    if (request.userId === actor) throw new ForbiddenException("Another officer must approve your own photo.");
    const updated = await tx.platformProfilePhotoRequest.updateMany({
      where: { requestId: request.requestId, status: "PENDING" },
      data: { status: decision, reviewedAt: now, reviewedByUserId: actor, reviewedTenantId: tenant, reviewNote: note || null },
    });
    if (!updated.count) throw new ConflictException("This photo request was already answered or withdrawn.");
    if (decision === "APPROVED") {
      await tx.platformUserAccount.update({
        where: { userId: request.userId },
        data: { profilePhotoKey: request.objectKey, profilePhotoMediaType: request.mediaType, profilePhotoUpdatedAt: now },
      });
    }
  }

  // ---------------------------------------------------------------- EQUB officers
  // Called by the EQUB workspace service inside its own authorized transaction.

  /** Waiting photo requests from active members of this EQUB. */
  static async equbRequests(tx: TenantTransaction, tenantId: string, workspaceId: string, actor: string) {
    const pending = await tx.platformProfilePhotoRequest.findMany({
      where: { status: "PENDING" },
      orderBy: { submittedAt: "asc" },
      select: { requestId: true, userId: true, submittedAt: true },
    });
    const members = await equbMembersOf(tx, tenantId, workspaceId, [...new Set(pending.map((row) => row.userId))]);
    const ids = pending.filter((row) => members.has(row.userId)).map((row) => row.userId);
    const accounts = ids.length ? await tx.platformUserAccount.findMany({
      where: { userId: { in: ids } },
      select: { userId: true, givenName: true, fatherName: true, grandfatherName: true, profilePhotoUpdatedAt: true },
    }) : [];
    const byUser = new Map(accounts.map((account) => [account.userId, account]));
    return {
      requests: pending.flatMap((row) => {
        const account = byUser.get(row.userId);
        const member = members.get(row.userId);
        if (!account || !member) return [];
        return [{
          requestId: row.requestId,
          userId: row.userId,
          cycleId: member.cycleId,
          memberName: fullName(account),
          currentPhotoUpdatedAt: account.profilePhotoUpdatedAt?.toISOString() ?? null,
          submittedAt: row.submittedAt.toISOString(),
          ownRequest: row.userId === actor,
        }];
      }),
    };
  }

  private static async equbRequest(tx: TenantTransaction, tenantId: string, workspaceId: string, requestId: string) {
    if (!SharedValidation.UuidSchema.safeParse(requestId).success) throw new NotFoundException();
    const request = await tx.platformProfilePhotoRequest.findFirst({
      where: { requestId },
      select: { requestId: true, userId: true, status: true, objectKey: true, mediaType: true },
    });
    if (!request) throw new NotFoundException("Photo request not found.");
    const member = (await equbMembersOf(tx, tenantId, workspaceId, [request.userId])).get(request.userId);
    if (!member) throw new NotFoundException("Photo request not found.");
    const account = await tx.platformUserAccount.findUniqueOrThrow({
      where: { userId: request.userId },
      select: { givenName: true, fatherName: true, grandfatherName: true },
    });
    return { request, cycleId: member.cycleId, memberName: fullName(account) };
  }

  static async equbRequestImage(tx: TenantTransaction, tenantId: string, workspaceId: string, requestId: string) {
    const { request } = await ProfilePhotoService.equbRequest(tx, tenantId, workspaceId, requestId);
    return { path: await photoPath(request.objectKey), mediaType: request.mediaType };
  }

  /** Approves or rejects; the caller writes the EQUB audit entry from the returned details. */
  static async decideEqub(tx: TenantTransaction, tenantId: string, workspaceId: string, actor: string, requestId: string, decision: "APPROVED" | "REJECTED", body: unknown, now: Date) {
    const note = body && typeof body === "object" && typeof (body as { note?: unknown }).note === "string" ? (body as { note: string }).note.trim().slice(0, 500) : "";
    const { request, cycleId, memberName } = await ProfilePhotoService.equbRequest(tx, tenantId, workspaceId, requestId);
    await ProfilePhotoService.applyDecision(tx, tenantId, actor, request, decision, note, now);
    await createInAppNotifications(tx, {
      tenantId,
      workspaceId,
      userIds: [request.userId],
      eventType: decision === "APPROVED" ? "EQUB_PROFILE_PHOTO_APPROVED" : "EQUB_PROFILE_PHOTO_REJECTED",
      payload: { requestId, cycleId, ...(note ? { note } : {}) },
      now,
    });
    return { requestId, status: decision, memberName, note, userId: request.userId };
  }

  /** An officer removes a person's photo (EQUB member edit). */
  static async removePhoto(tx: TenantTransaction, userId: string) {
    const account = await tx.platformUserAccount.findUnique({ where: { userId }, select: { profilePhotoKey: true } });
    if (!account?.profilePhotoKey) return false;
    await tx.platformUserAccount.update({
      where: { userId },
      data: { profilePhotoKey: null, profilePhotoMediaType: null, profilePhotoUpdatedAt: null },
    });
    return true;
  }

  /** Officer registration: a photo uploaded to this organization becomes the person's photo. */
  static async adoptRegistrationPhoto(tx: TenantTransaction, tenantId: string, userId: string, fileId: string, now: Date, replace = false) {
    if (!SharedValidation.UuidSchema.safeParse(fileId).success) throw new BadRequestException("The profile photo could not be found. Upload it again.");
    const file = await tx.recordsFileObject.findFirst({
      where: { tenantId, fileId, status: "ACTIVE" },
      select: { objectKey: true, mediaType: true },
    });
    if (!file || !file.mediaType || !PHOTO_TYPES[file.mediaType] || !file.objectKey.includes("/profile-photo/"))
      throw new BadRequestException("The profile photo could not be found. Upload it again.");
    const account = await tx.platformUserAccount.findUnique({ where: { userId }, select: { profilePhotoKey: true } });
    // A photo the person already has (approved in another organization, or their own) is kept.
    if (account?.profilePhotoKey && !replace) return false;
    await tx.platformUserAccount.update({
      where: { userId },
      data: { profilePhotoKey: file.objectKey, profilePhotoMediaType: file.mediaType, profilePhotoUpdatedAt: now },
    });
    return true;
  }
}
