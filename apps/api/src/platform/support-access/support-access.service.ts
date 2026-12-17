import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
import { Prisma, prisma, withTenantTransaction, type TenantTransaction } from "@biquedir/database";
import { SharedValidation } from "@biquedir/validation";
import { enrichAuditContext } from "../../bootstrap/audit-helpers.js";
import { AuthenticationRequiredError, resolveAuthorizedRequest } from "../identity-access/authenticated-request.js";
import { createInAppNotifications, edirOfficerUserIds, equbOfficerUserIds } from "../notifications/in-app.js";
import { notifyPlatformAdmins } from "../notifications/platform-notifications.js";
import {
  ensureSupportRole,
  SUPPORT_MAX_DAYS,
  type SupportAccessLevel,
  type SupportProduct,
} from "./support-access.js";

type CaseStatus = "PENDING" | "REJECTED" | "CANCELLED" | "ACTIVE" | "EXPIRED" | "ENDED";

const caseSelect = {
  supportCaseId: true,
  tenantId: true,
  purpose: true,
  status: true,
  productCode: true,
  workspaceId: true,
  accessLevel: true,
  durationDays: true,
  openedAt: true,
  closedAt: true,
  reviewedAt: true,
  reviewNote: true,
  requestedByUserRef: { select: { givenName: true, fatherName: true, loginIdentifier: true, authUser: { select: { name: true } } } },
  reviewedByUserRef: { select: { givenName: true, fatherName: true, loginIdentifier: true, authUser: { select: { name: true } } } },
  platformsupportaccessgrantBySupportCaseId: {
    orderBy: { createdAt: "desc" },
    take: 1,
    select: {
      supportGrantId: true,
      startsAt: true,
      expiresAt: true,
      revokedAt: true,
      revokedByUserRef: { select: { givenName: true, fatherName: true, loginIdentifier: true, authUser: { select: { name: true } } } },
    },
  },
} satisfies Prisma.PlatformSupportCaseSelect;

type CaseRow = Prisma.PlatformSupportCaseGetPayload<{ select: typeof caseSelect }>;

type UserNameRef = { givenName: string | null; fatherName: string | null; loginIdentifier: string | null; authUser: { name: string | null } | null } | null;

function userName(user: UserNameRef) {
  if (!user) return null;
  const name = [user.givenName, user.fatherName].filter(Boolean).join(" ").trim();
  return name || user.authUser?.name?.trim() || user.loginIdentifier || null;
}

function product(value: unknown): SupportProduct {
  const code = String(value ?? "").toUpperCase();
  if (code !== "EDIR" && code !== "EQUB") throw new BadRequestException("Choose EDIR or EQUB.");
  return code;
}

function uuid(value: unknown, message = "Not found.") {
  if (typeof value !== "string" || !SharedValidation.UuidSchema.safeParse(value).success) throw new NotFoundException(message);
  return value;
}

function caseStatus(row: CaseRow, now: Date): CaseStatus {
  const grant = row.platformsupportaccessgrantBySupportCaseId[0];
  if (row.status === "ACTIVE" && grant && !grant.revokedAt && grant.expiresAt <= now) return "EXPIRED";
  return row.status as CaseStatus;
}

async function workspaceInfo(tx: TenantTransaction, tenantId: string, productCode: SupportProduct, workspaceId: string) {
  const row = productCode === "EDIR"
    ? await tx.edirWorkspace.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId }, select: { name: true, organizationCode: true, status: true } })
    : await tx.equbWorkspace.findFirst({ where: { tenantId, equbWorkspaceId: workspaceId }, select: { name: true, organizationCode: true, status: true } });
  return row && row.status !== "DECOMMISSIONED" ? row : null;
}

function present(row: CaseRow, now: Date, workspace?: { name: string; organizationCode: string } | null, tenantName?: string) {
  const grant = row.platformsupportaccessgrantBySupportCaseId[0];
  const status = caseStatus(row, now);
  return {
    id: row.supportCaseId,
    tenantId: row.tenantId,
    organizationName: tenantName ?? null,
    product: row.productCode as SupportProduct,
    workspaceId: row.workspaceId,
    workspaceName: workspace?.name ?? null,
    organizationCode: workspace?.organizationCode ?? null,
    accessLevel: row.accessLevel as SupportAccessLevel,
    durationDays: row.durationDays,
    reason: row.purpose,
    status,
    requestedAt: row.openedAt.toISOString(),
    requestedByName: userName(row.requestedByUserRef),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewedByName: userName(row.reviewedByUserRef),
    reviewNote: row.reviewNote,
    startsAt: grant?.startsAt.toISOString() ?? null,
    expiresAt: grant?.expiresAt.toISOString() ?? null,
    endedAt: grant?.revokedAt?.toISOString() ?? (status === "EXPIRED" ? grant?.expiresAt.toISOString() ?? null : null),
    endedByName: userName(grant?.revokedByUserRef ?? null),
  };
}

export type SupportCaseView = ReturnType<typeof present>;

async function supportAudit(
  tx: TenantTransaction,
  input: { tenantId: string; actor: string; product: SupportProduct; workspaceId: string; caseId: string; action: string; role: string; details?: Prisma.InputJsonObject },
) {
  await tx.auditAuditEvent.create({
    data: {
      tenantId: input.tenantId,
      actorUserId: input.actor,
      effectiveActorUserId: input.actor,
      domain: input.product,
      resourceType: "SUPPORT_ACCESS",
      resourceId: input.caseId,
      action: input.action,
      correlationId: randomUUID(),
      contextJson: enrichAuditContext({ workspaceId: input.workspaceId, ...(input.details ?? {}), performedByRole: input.role }),
    },
  });
}

/** The officer title of the approving user, for the audit log ("who approved"). */
async function officerRoleLabel(tx: TenantTransaction, tenantId: string, product: SupportProduct, workspaceId: string, actor: string) {
  if (product === "EDIR") {
    const membership = await tx.edirMembership.findFirst({
      where: { tenantId, edirWorkspaceId: workspaceId, userId: actor, currentHeadUserId: null, memberRole: { in: ["CHAIRPERSON", "SECRETARY", "COLLECTOR"] } },
      select: { memberRole: true },
    });
    const label = roleLabel(membership?.memberRole);
    if (label) return label;
  }
  const now = new Date();
  const assignment = await tx.platformRoleAssignment.findFirst({
    where: {
      tenantId,
      userId: actor,
      effectiveFrom: { lte: now },
      AND: [
        { OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
        { OR: [{ resourceId: workspaceId }, { resourceId: null }] },
      ],
      roleRef: { roleCode: { in: ["CHAIRPERSON", "SECRETARY", "COLLECTOR"] }, status: "ACTIVE" },
    },
    select: { roleRef: { select: { roleCode: true } } },
  });
  return roleLabel(assignment?.roleRef.roleCode) ?? "Officer";
}

function roleLabel(code: string | null | undefined) {
  return code === "CHAIRPERSON" ? "Chairperson" : code === "SECRETARY" ? "Secretary" : code === "COLLECTOR" ? "Collector" : undefined;
}

/** Ends the access a grant gave: the tenant access and role assignment stop now. */
async function revokeGrant(tx: TenantTransaction, tenantId: string, caseId: string, actor: string, now: Date) {
  const grant = await tx.platformSupportAccessGrant.findFirst({
    where: { tenantId, supportCaseId: caseId, revokedAt: null },
    select: { supportGrantId: true, scopeJson: true, startsAt: true },
  });
  if (!grant) return;
  const scope = (grant.scopeJson ?? {}) as { tenantAccessId?: string; roleAssignmentId?: string };
  // effective_to must be after effective_from; an access ended in the same instant it began ends 1 ms later.
  const endAt = now > grant.startsAt ? now : new Date(grant.startsAt.getTime() + 1);
  if (scope.roleAssignmentId)
    await tx.platformRoleAssignment.updateMany({ where: { tenantId, roleAssignmentId: scope.roleAssignmentId, OR: [{ effectiveTo: null }, { effectiveTo: { gt: endAt } }] }, data: { effectiveTo: endAt } });
  if (scope.tenantAccessId)
    await tx.platformTenantAccess.updateMany({
      where: { tenantId, tenantAccessId: scope.tenantAccessId, OR: [{ effectiveTo: null }, { effectiveTo: { gt: endAt } }] },
      data: { effectiveTo: endAt, revokedAt: now, revokedByUserId: actor },
    });
  await tx.platformSupportAccessGrant.update({ where: { supportGrantId: grant.supportGrantId }, data: { revokedAt: now, revokedByUserId: actor } });
}

const OFFICER_ROLES = ["CHAIRPERSON", "SECRETARY", "COLLECTOR"];

/** Only a chairperson, secretary or collector of this EDIR or EQUB answers support requests. */
async function isOfficer(tx: TenantTransaction, tenantId: string, productCode: SupportProduct, workspaceId: string, userId: string, now = new Date()) {
  if (productCode === "EDIR") {
    const membership = await tx.edirMembership.findFirst({
      where: { tenantId, edirWorkspaceId: workspaceId, userId, currentStatus: "ACTIVE", currentHeadUserId: null, memberRole: { in: OFFICER_ROLES } },
      select: { edirMembershipId: true },
    });
    if (membership) return true;
  }
  const assignment = await tx.platformRoleAssignment.findFirst({
    where: {
      tenantId,
      userId,
      effectiveFrom: { lte: now },
      AND: [
        { OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
        { OR: [{ resourceId: workspaceId }, { resourceId: null }] },
        { OR: [{ domainScope: productCode }, { domainScope: null }] },
      ],
      roleRef: { roleCode: { in: OFFICER_ROLES }, status: "ACTIVE" },
    },
    select: { roleAssignmentId: true },
  });
  return !!assignment;
}

async function officerIds(tx: TenantTransaction, tenantId: string, productCode: SupportProduct, workspaceId: string) {
  const candidates = productCode === "EDIR" ? await edirOfficerUserIds(tx, tenantId, workspaceId) : await equbOfficerUserIds(tx, tenantId, workspaceId);
  const officers: string[] = [];
  for (const userId of candidates) if (await isOfficer(tx, tenantId, productCode, workspaceId, userId)) officers.push(userId);
  return officers;
}

/** Runs `task` for every item with at most `limit` running at once; results keep the input order. */
async function mapWithLimit<T, R>(items: readonly T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]!);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export class SupportAccessService {
  // ---------------------------------------------------------------- platform side

  /** Every support request, plus the workspaces a new request can be made for. */
  async platformList(now = new Date()) {
    const tenants = await prisma.platformTenant.findMany({
      where: { lifecycleStatus: "ACTIVE" },
      select: { tenantId: true, name: true },
      orderBy: { name: "asc" },
    });
    const perTenant = await mapWithLimit(tenants, 4, (tenant) => withTenantTransaction(tenant.tenantId, async (tx) => {
      const [edir, equb, cases] = await Promise.all([
        tx.edirWorkspace.findMany({ where: { tenantId: tenant.tenantId, status: { not: "DECOMMISSIONED" } }, select: { edirWorkspaceId: true, name: true, organizationCode: true, status: true } }),
        tx.equbWorkspace.findMany({ where: { tenantId: tenant.tenantId, status: { not: "DECOMMISSIONED" } }, select: { equbWorkspaceId: true, name: true, organizationCode: true, status: true } }),
        tx.platformSupportCase.findMany({ where: { tenantId: tenant.tenantId, workspaceId: { not: null } }, select: caseSelect, orderBy: { openedAt: "desc" }, take: 50 }),
      ]);
      const workspaces = [
        ...edir.map((row) => ({ tenantId: tenant.tenantId, organizationName: tenant.name, product: "EDIR" as const, workspaceId: row.edirWorkspaceId, name: row.name, organizationCode: row.organizationCode, status: row.status })),
        ...equb.map((row) => ({ tenantId: tenant.tenantId, organizationName: tenant.name, product: "EQUB" as const, workspaceId: row.equbWorkspaceId, name: row.name, organizationCode: row.organizationCode, status: row.status })),
      ];
      const byId = new Map(workspaces.map((row) => [row.workspaceId, row]));
      return { workspaces, requests: cases.map((row) => present(row, now, row.workspaceId ? byId.get(row.workspaceId) : null, tenant.name)) };
    }));
    return {
      workspaces: perTenant.flatMap((item) => item.workspaces).sort((a, b) => a.name.localeCompare(b.name)),
      requests: perTenant.flatMap((item) => item.requests).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)),
    };
  }

  async request(operator: string, input: unknown) {
    const data = (input ?? {}) as Record<string, unknown>;
    const tenantId = uuid(data.tenantId, "Choose an organization.");
    const productCode = product(data.product);
    const workspaceId = uuid(data.workspaceId, "Choose an organization.");
    const accessLevel = data.accessLevel === "VIEW_ONLY" || data.accessLevel === "VIEW_AND_EDIT" ? data.accessLevel : null;
    if (!accessLevel) throw new BadRequestException("Choose view only or view and edit.");
    const durationDays = Number(data.durationDays);
    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > SUPPORT_MAX_DAYS)
      throw new BadRequestException(`Choose between 1 and ${SUPPORT_MAX_DAYS} days.`);
    const reason = typeof data.reason === "string" ? data.reason.trim() : "";
    if (reason.length < 3) throw new BadRequestException("Explain what needs to be fixed.");
    if (reason.length > 1000) throw new BadRequestException("Keep the reason under 1000 characters.");
    const now = new Date();
    const tenant = await prisma.platformTenant.findFirst({ where: { tenantId, lifecycleStatus: "ACTIVE" }, select: { name: true } });
    if (!tenant) throw new NotFoundException("Organization not found.");

    return withTenantTransaction(tenantId, async (tx) => {
      const workspace = await workspaceInfo(tx, tenantId, productCode, workspaceId);
      if (!workspace) throw new NotFoundException("Organization not found.");
      // Serialize requests for this workspace so two administrators cannot both open one.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`support:${workspaceId}`}))`;
      const open = await tx.platformSupportCase.findMany({
        where: { tenantId, workspaceId, status: { in: ["PENDING", "ACTIVE"] } },
        select: caseSelect,
      });
      if (open.some((row) => row.status === "PENDING")) throw new ConflictException("A support request for this organization is already waiting for approval.");
      if (open.some((row) => caseStatus(row, now) === "ACTIVE")) throw new ConflictException("Support access to this organization is already active.");
      const ownAccess = await tx.platformTenantAccess.findFirst({
        where: { tenantId, userId: operator, accessStatus: "ACTIVE", effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
        select: { tenantAccessId: true },
      });
      if (ownAccess) throw new ConflictException("You already have access to this organization.");
      const created = await tx.platformSupportCase.create({
        data: { tenantId, purpose: reason, status: "PENDING", requestedByUserId: operator, productCode, workspaceId, accessLevel, durationDays, openedAt: now },
        select: caseSelect,
      });
      await supportAudit(tx, {
        tenantId, actor: operator, product: productCode, workspaceId, caseId: created.supportCaseId, action: "SUPPORT_ACCESS_REQUESTED", role: "Platform Admin",
        details: { accessLevel, durationDays, reason },
      });
      await createInAppNotifications(tx, {
        tenantId,
        userIds: await officerIds(tx, tenantId, productCode, workspaceId),
        eventType: "SUPPORT_ACCESS_REQUESTED",
        workspaceId,
        sourceDomain: productCode,
        payload: { caseId: created.supportCaseId, product: productCode, organizationName: workspace.name, accessLevel, durationDays, reason: reason.slice(0, 300) },
        now,
      });
      return present(created, now, workspace, tenant.name);
    });
  }

  /** The platform administrator withdraws a request that is still waiting. */
  cancel(operator: string, tenantIdValue: unknown, caseIdValue: unknown) {
    const tenantId = uuid(tenantIdValue);
    const caseId = uuid(caseIdValue);
    return withTenantTransaction(tenantId, async (tx) => {
      const now = new Date();
      const row = await this.lockedCase(tx, tenantId, caseId);
      if (row.status !== "PENDING") throw new ConflictException("Only a request waiting for approval can be withdrawn.");
      const updated = await tx.platformSupportCase.update({ where: { supportCaseId: caseId }, data: { status: "CANCELLED", closedAt: now }, select: caseSelect });
      await supportAudit(tx, { tenantId, actor: operator, product: row.productCode as SupportProduct, workspaceId: row.workspaceId!, caseId, action: "SUPPORT_ACCESS_CANCELLED", role: "Platform Admin" });
      return present(updated, now);
    });
  }

  /** The platform administrator ends their own support access early. */
  platformEnd(operator: string, tenantIdValue: unknown, caseIdValue: unknown) {
    const tenantId = uuid(tenantIdValue);
    const caseId = uuid(caseIdValue);
    return withTenantTransaction(tenantId, async (tx) => {
      const now = new Date();
      const row = await this.lockedCase(tx, tenantId, caseId);
      const updated = await this.end(tx, row, operator, now);
      const productCode = row.productCode as SupportProduct;
      await supportAudit(tx, { tenantId, actor: operator, product: productCode, workspaceId: row.workspaceId!, caseId, action: "SUPPORT_ACCESS_ENDED", role: "Platform Admin" });
      await createInAppNotifications(tx, {
        tenantId,
        userIds: await officerIds(tx, tenantId, productCode, row.workspaceId!),
        eventType: "SUPPORT_ACCESS_ENDED",
        workspaceId: row.workspaceId!,
        sourceDomain: productCode,
        payload: { caseId, product: productCode, endedBy: "PLATFORM" },
        now,
      });
      return present(updated, now);
    });
  }

  // ---------------------------------------------------------------- organization side

  /** Requests for one EDIR or EQUB, for its officers. */
  workspaceList(headers: Headers, tenantId: string, productValue: string, workspaceId: string) {
    return this.officerOperation(headers, tenantId, productValue, workspaceId, async (tx, _actor, productCode, now) => {
      const rows = await tx.platformSupportCase.findMany({
        where: { tenantId, workspaceId, productCode },
        select: caseSelect,
        orderBy: { openedAt: "desc" },
        take: 100,
      });
      return { requests: rows.map((row) => present(row, now)) };
    });
  }

  async approve(headers: Headers, tenantId: string, productValue: string, workspaceId: string, caseIdValue: string) {
    const caseId = uuid(caseIdValue);
    const result = await this.officerOperation(headers, tenantId, productValue, workspaceId, async (tx, actor, productCode, now) => {
      const row = await this.lockedCase(tx, tenantId, caseId, workspaceId);
      if (row.status !== "PENDING") throw new ConflictException("This request has already been answered.");
      const operator = await tx.platformSupportCase.findUnique({ where: { supportCaseId: caseId }, select: { requestedByUserId: true } });
      if (!operator?.requestedByUserId) throw new ConflictException("The administrator who asked for this access no longer exists.");
      const operatorUserId = operator.requestedByUserId;
      const account = await tx.platformUserAccount.findUnique({ where: { userId: operatorUserId }, select: { accountStatus: true } });
      if (account?.accountStatus !== "ACTIVE") throw new ConflictException("The administrator who asked for this access is no longer active.");
      const ownAccess = await tx.platformTenantAccess.findFirst({
        where: { tenantId, userId: operatorUserId, accessStatus: "ACTIVE", effectiveFrom: { lte: now }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
        select: { tenantAccessId: true },
      });
      if (ownAccess) throw new ConflictException("This administrator already has access to your organization.");
      const level = row.accessLevel as SupportAccessLevel;
      const expiresAt = new Date(now.getTime() + (row.durationDays ?? 1) * 86_400_000);
      const roleId = await ensureSupportRole(tx, tenantId, productCode, level);
      const access = await tx.platformTenantAccess.create({
        data: { tenantId, userId: operatorUserId, accessStatus: "ACTIVE", effectiveFrom: now, effectiveTo: expiresAt, grantedByUserId: actor },
        select: { tenantAccessId: true },
      });
      const assignment = await tx.platformRoleAssignment.create({
        data: {
          tenantId,
          userId: operatorUserId,
          roleId,
          tenantAccessId: access.tenantAccessId,
          domainScope: productCode,
          resourceType: `${productCode}_WORKSPACE`,
          resourceId: workspaceId,
          effectiveFrom: now,
          effectiveTo: expiresAt,
          assignedByUserId: actor,
        },
        select: { roleAssignmentId: true },
      });
      await tx.platformSupportAccessGrant.create({
        data: {
          supportCaseId: caseId,
          tenantId,
          operatorUserId,
          scopeJson: { product: productCode, workspaceId, accessLevel: level, tenantAccessId: access.tenantAccessId, roleAssignmentId: assignment.roleAssignmentId },
          startsAt: now,
          expiresAt,
        },
      });
      const updated = await tx.platformSupportCase.update({
        where: { supportCaseId: caseId },
        data: { status: "ACTIVE", approvedByUserId: actor, reviewedByUserId: actor, reviewedAt: now },
        select: caseSelect,
      });
      await supportAudit(tx, {
        tenantId, actor, product: productCode, workspaceId, caseId, action: "SUPPORT_ACCESS_APPROVED",
        role: await officerRoleLabel(tx, tenantId, productCode, workspaceId, actor),
        details: { accessLevel: level, durationDays: row.durationDays, expiresAt: expiresAt.toISOString() },
      });
      const tenant = await tx.platformTenant.findFirst({ where: { tenantId }, select: { name: true } });
      const workspace = await workspaceInfo(tx, tenantId, productCode, workspaceId);
      return {
        view: present(updated, now),
        notice: {
          eventType: "PLATFORM_SUPPORT_ACCESS_APPROVED" as const, product: productCode, tenantId, workspaceId,
          payload: { caseId, organizationName: workspace?.name ?? tenant?.name ?? "", organizationCode: workspace?.organizationCode ?? null, accessLevel: level, expiresAt: expiresAt.toISOString() },
        },
      };
    });
    // After the commit: a notification must never take part in (or abort) the decision's transaction.
    await notifyPlatformAdmins(result.notice);
    return result.view;
  }

  async reject(headers: Headers, tenantId: string, productValue: string, workspaceId: string, caseIdValue: string, input: unknown) {
    const caseId = uuid(caseIdValue);
    const note = typeof (input as { note?: unknown } | null)?.note === "string" ? ((input as { note: string }).note).trim().slice(0, 500) : "";
    const result = await this.officerOperation(headers, tenantId, productValue, workspaceId, async (tx, actor, productCode, now) => {
      const row = await this.lockedCase(tx, tenantId, caseId, workspaceId);
      if (row.status !== "PENDING") throw new ConflictException("This request has already been answered.");
      const updated = await tx.platformSupportCase.update({
        where: { supportCaseId: caseId },
        data: { status: "REJECTED", reviewedByUserId: actor, reviewedAt: now, reviewNote: note || null, closedAt: now },
        select: caseSelect,
      });
      await supportAudit(tx, {
        tenantId, actor, product: productCode, workspaceId, caseId, action: "SUPPORT_ACCESS_REJECTED",
        role: await officerRoleLabel(tx, tenantId, productCode, workspaceId, actor),
        details: note ? { reason: note } : {},
      });
      const workspace = await workspaceInfo(tx, tenantId, productCode, workspaceId);
      return {
        view: present(updated, now),
        notice: {
          eventType: "PLATFORM_SUPPORT_ACCESS_REJECTED" as const, product: productCode, tenantId, workspaceId,
          payload: { caseId, organizationName: workspace?.name ?? "", note: note || null },
        },
      };
    });
    await notifyPlatformAdmins(result.notice);
    return result.view;
  }

  /** An officer ends support access before it expires. */
  async officerEnd(headers: Headers, tenantId: string, productValue: string, workspaceId: string, caseIdValue: string) {
    const caseId = uuid(caseIdValue);
    const result = await this.officerOperation(headers, tenantId, productValue, workspaceId, async (tx, actor, productCode, now) => {
      const row = await this.lockedCase(tx, tenantId, caseId, workspaceId);
      const updated = await this.end(tx, row, actor, now);
      await supportAudit(tx, {
        tenantId, actor, product: productCode, workspaceId, caseId, action: "SUPPORT_ACCESS_ENDED",
        role: await officerRoleLabel(tx, tenantId, productCode, workspaceId, actor),
      });
      const workspace = await workspaceInfo(tx, tenantId, productCode, workspaceId);
      return {
        view: present(updated, now),
        notice: {
          eventType: "PLATFORM_SUPPORT_ACCESS_ENDED" as const, product: productCode, tenantId, workspaceId,
          payload: { caseId, organizationName: workspace?.name ?? "" },
        },
      };
    });
    await notifyPlatformAdmins(result.notice);
    return result.view;
  }

  // ---------------------------------------------------------------- shared

  private async end(tx: TenantTransaction, row: CaseRow, actor: string, now: Date) {
    if (caseStatus(row, now) !== "ACTIVE") throw new ConflictException("This support access is not active.");
    await revokeGrant(tx, row.tenantId, row.supportCaseId, actor, now);
    return tx.platformSupportCase.update({ where: { supportCaseId: row.supportCaseId }, data: { status: "ENDED", closedAt: now }, select: caseSelect });
  }

  private async lockedCase(tx: TenantTransaction, tenantId: string, caseId: string, workspaceId?: string) {
    await tx.$queryRaw`SELECT support_case_id FROM platform.support_case WHERE tenant_id = ${tenantId}::uuid AND support_case_id = ${caseId}::uuid FOR UPDATE`;
    const row = await tx.platformSupportCase.findFirst({
      where: { tenantId, supportCaseId: caseId, workspaceId: workspaceId ?? { not: null } },
      select: caseSelect,
    });
    if (!row) throw new NotFoundException("Support request not found.");
    return row;
  }

  /** Signed-in officer (Chairperson, Secretary or Collector) of this EDIR or EQUB. */
  private async officerOperation<T>(
    headers: Headers,
    tenantId: string,
    productValue: string,
    workspaceId: string,
    work: (tx: TenantTransaction, actor: string, productCode: SupportProduct, now: Date) => Promise<T>,
  ) {
    const productCode = product(productValue);
    uuid(tenantId);
    uuid(workspaceId);
    const now = new Date();
    const request = {
      permissionCode: `${productCode}_WORKSPACE_ACCESS`,
      domainScope: productCode,
      productCode,
      resourceType: `${productCode}_WORKSPACE`,
      resourceId: workspaceId,
    };
    try {
      const resolved = await resolveAuthorizedRequest(headers, tenantId, request, now);
      return await withTenantTransaction(resolved.tenant.tenantId, async (tx) => {
        const user = await tx.platformUserAccount.findUnique({ where: { userId: resolved.tenant.userId }, select: { accountStatus: true, authUserId: true } });
        if (user?.accountStatus !== "ACTIVE" || user.authUserId !== resolved.authUserId) throw new Permissions.AuthorizationDeniedError();
        await Authorization.authorizeTenantOperation(resolved.tenant, request, now, tx);
        if (!await workspaceInfo(tx, tenantId, productCode, workspaceId)) throw new NotFoundException();
        await tx.$executeRaw`SELECT set_config(${productCode === "EDIR" ? "app.edir_workspace_id" : "app.equb_workspace_id"}, ${workspaceId}, true)`;
        if (!await isOfficer(tx, tenantId, productCode, workspaceId, resolved.tenant.userId))
          throw new ForbiddenException("Only the chairperson, secretary or collector can manage support access.");
        return work(tx, resolved.tenant.userId, productCode, now);
      });
    } catch (error) {
      if (error instanceof AuthenticationRequiredError) throw new UnauthorizedException();
      if (error instanceof Permissions.AuthorizationDeniedError || error instanceof TenantContext.TenantContextResolutionError) throw new ForbiddenException();
      throw error;
    }
  }
}
