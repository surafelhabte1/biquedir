import { ConflictException, NotFoundException } from "@nestjs/common";
import { addisDayStart, addisInstantDayStart } from "../../bootstrap/time.js";
import { Prisma } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import { registrationRules } from "../../edir/rules/registration-rules.js";
import { ensureEdirRoleCatalog, ensureEqubRoleCatalog, splitFullName } from "../roles/officer-roles.js";
import { defaultCycleFrequencyForPlan, seedWorkspaceFirstCycle } from "../../equb/workspace/seed-cycle.js";
import { assignSubscriptionPlan } from "../subscription-plans/subscription-assignment.js";

type Product = "EDIR" | "EQUB";

async function normalizedPhone(tx: Prisma.TransactionClient, phone: string) {
  const [row] = await tx.$queryRaw<{ normalized: string | null }[]>`
    SELECT platform.normalize_phone(${phone}) AS normalized`;
  return row?.normalized ?? phone;
}

export async function approveRegistration(
  tx: Prisma.TransactionClient,
  actorUserId: string,
  product: Product,
  registrationRequestId: string,
  subscriptionPlanId?: string,
  equbBillingMode: "PER_CYCLE" | "PER_ROUND" = "PER_CYCLE",
) {
  const locked = await tx.$queryRaw<{ registration_request_id: string }[]>`
    SELECT registration_request_id
    FROM platform.registration_request
    WHERE registration_request_id = ${registrationRequestId}::uuid
      AND product_code = ${product}
    FOR UPDATE
  `;
  if (!locked.length) throw new NotFoundException("Registration request not found.");

  const request = await tx.platformRegistrationRequest.findUnique({
    where: { registrationRequestId },
  }) as {
    registrationRequestId: string;
    productCode: string;
    workspaceName: string;
    description: string | null;
    administratorName: string | null;
    administratorPhone: string;
    status: string;
  } | null;
  if (!request || request.status !== "PENDING") throw new ConflictException("This registration request has already been reviewed.");
  const loginPhone = await normalizedPhone(tx, request.administratorPhone);

  const tenantId = randomUUID();
  const tenantCode = `${product}-REG-${registrationRequestId.toUpperCase()}`;
  await tx.platformTenant.create({
    data: {
      tenantId,
      tenantCode,
      tenantType: product,
      edirWorkspaceCapacity: product === "EDIR" ? 1 : null,
      name: request.workspaceName,
      description: request.description,
      contactInformation: loginPhone,
      lifecycleStatus: "ACTIVE",
    },
  });

  await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;

  const profile = {
    ...(request.description ? { description: request.description } : {}),
    administrator: { name: request.administratorName ?? "", phone: loginPhone },
  } satisfies Prisma.InputJsonValue;

  await tx.platformRegistrationRequest.update({
    where: { registrationRequestId },
    data: { status: "APPROVED", reviewedAt: new Date(), reviewNotes: `Approved as ${tenantCode}.`, passwordHash: null },
  });
  // Signal the approval context before touching platform.user_account. Its RLS read policy allows
  // reads while this flag is set, which is required for the INSERT ... RETURNING below (and the
  // existing-account lookup) to see rows the registered user is not yet linked to. Set for both products
  // here so EDIR is covered too (not only EQUB), ahead of the shared account create.
  const approvalConfigKey = product === "EQUB"
    ? "app.equb_approval_request_id"
    : "app.edir_approval_request_id";
  await tx.$queryRaw`SELECT set_config(${approvalConfigKey}, ${registrationRequestId}, true)`;

  // Find or create the registering user's platform account by phone.
  const existing = await tx.platformUserAccount.findFirst({
    where: { phone: loginPhone },
    select: { userId: true, accountStatus: true },
  });
  if (existing && existing.accountStatus !== "ACTIVE")
    throw new ConflictException(
      "This number belongs to an account that is not active. Ask a platform administrator to review it.",
    );
  const registrationUser = existing
    ? existing
    : await tx.platformUserAccount.create({
        data: {
          phone: loginPhone,
          loginIdentifier: loginPhone,
          ...splitFullName(request.administratorName ?? ""),
          accountStatus: "ACTIVE",
        },
        select: { userId: true },
      });

  // Grant tenant access.
  const tenantAccess = await tx.platformTenantAccess.findFirst({
    where: { tenantId, userId: registrationUser.userId },
    select: { tenantAccessId: true },
  });
  if (!tenantAccess) {
    await tx.platformTenantAccess.create({
      data: {
        tenantId,
        userId: registrationUser.userId,
        accessStatus: "ACTIVE",
        grantedByUserId: actorUserId,
      },
    });
  }

  let workspaceId: string;
  let workspaceCode: string;
  if (product === "EDIR") {
    await ensureEdirRoleCatalog(tx, tenantId);
    await tx.$queryRaw`SELECT set_config('app.edir_approval_request_id', ${registrationRequestId}, true)`;
    const workspace = await tx.edirWorkspace.create({
      data: { tenantId, name: request.workspaceName, status: "ACTIVE", profileJson: profile, lastMemberNumber: 1n },
      select: { edirWorkspaceId: true, organizationCode: true },
    });
    workspaceId = workspace.edirWorkspaceId;
    workspaceCode = workspace.organizationCode;

    const membership = await tx.edirMembership.create({
      data: {
        tenantId,
        edirWorkspaceId: workspaceId,
        userId: registrationUser.userId,
        memberNumber: "1",
        currentStatus: "ACTIVE",
        memberRole: "CHAIRPERSON",
        joinDate: addisDayStart(),
      },
      select: { edirMembershipId: true },
    });
    await tx.edirMembershipHistory.create({
      data: {
        tenantId,
        edirMembershipId: membership.edirMembershipId,
        status: "ACTIVE",
        effectiveFrom: addisInstantDayStart(),
        changedByUserId: actorUserId,
      },
    });
    await tx.edirRuleVersion.create({
      data: {
        tenantId,
        edirWorkspaceId: workspaceId,
        versionNo: 1,
        effectiveFrom: addisInstantDayStart(),
        status: "ACTIVE",
        rulePayload: registrationRules as unknown as Prisma.InputJsonValue,
        createdByUserId: actorUserId,
      },
    });
    if (subscriptionPlanId) {
      await assignSubscriptionPlan(tx, actorUserId, { productCode: "EDIR", tenantId, edirWorkspaceId: workspaceId }, subscriptionPlanId);
    }
  } else {
    await ensureEqubRoleCatalog(tx, tenantId);
    const workspace = await tx.equbWorkspace.create({
      data: { tenantId, name: request.workspaceName, status: "ACTIVE", profileJson: profile },
      select: { equbWorkspaceId: true, organizationCode: true },
    });
    workspaceId = workspace.equbWorkspaceId;
    workspaceCode = workspace.organizationCode;
    const defaultFrequency = subscriptionPlanId ? await defaultCycleFrequencyForPlan(tx, subscriptionPlanId, profile) : "MONTHLY";
    const firstCycleId = await seedWorkspaceFirstCycle(tx, tenantId, workspace.equbWorkspaceId, profile, registrationUser.userId, defaultFrequency);
    if (subscriptionPlanId) {
      await assignSubscriptionPlan(tx, actorUserId, { productCode: "EQUB", tenantId, equbCycleId: firstCycleId }, subscriptionPlanId, new Date(), { billingMode: equbBillingMode });
    }

  }

  // The registration account must receive the product officer assignment as
  // well as tenant access. Workspace discovery authorizes against this role
  // assignment; EDIR membership alone is not an access grant. The first creator
  // is the chairperson (all officer roles share the same operational permissions).
  const chairpersonRole = await tx.platformRole.findFirst({
    where: { tenantId, roleCode: "CHAIRPERSON", status: "ACTIVE" },
    select: { roleId: true },
  });
  const activeAccess = await tx.platformTenantAccess.findFirst({
    where: { tenantId, userId: registrationUser.userId, accessStatus: "ACTIVE" },
    select: { tenantAccessId: true },
  });
  if (!chairpersonRole || !activeAccess) {
    throw new ConflictException("The registered chairperson's organization access could not be configured.");
  }
  const activeChairpersonAssignment = await tx.platformRoleAssignment.findFirst({
    where: {
      tenantId,
      userId: registrationUser.userId,
      tenantAccessId: activeAccess.tenantAccessId,
      roleId: chairpersonRole.roleId,
      effectiveFrom: { lte: new Date() },
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }],
    },
    select: { roleAssignmentId: true },
  });
  if (!activeChairpersonAssignment) {
    await tx.platformRoleAssignment.create({
      data: {
        tenantId,
        userId: registrationUser.userId,
        tenantAccessId: activeAccess.tenantAccessId,
        roleId: chairpersonRole.roleId,
        domainScope: product,
        assignedByUserId: actorUserId,
      },
    });
  }

  await tx.auditAuditEvent.create({
    data: {
      tenantId,
      actorUserId,
      effectiveActorUserId: actorUserId,
      domain: "PLATFORM",
      resourceType: "REGISTRATION_REQUEST",
      resourceId: registrationRequestId,
      action: `${product}_REGISTRATION_APPROVED`,
      correlationId: randomUUID(),
      contextJson: { tenantCode, workspaceId, workspaceCode, administratorPhone: loginPhone },
    },
  });
  return { tenantId, tenantCode, workspaceId, workspaceCode, name: request.workspaceName, administratorPhone: loginPhone };
}
