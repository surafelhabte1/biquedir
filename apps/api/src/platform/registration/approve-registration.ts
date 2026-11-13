import { ConflictException, NotFoundException } from "@nestjs/common";
import { Prisma } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import { registrationRules, utcDayStart } from "../../edir/rules/registration-rules.js";
import { ensureEdirRoleCatalog } from "../roles/officer-roles.js";

type Product = "EDIR" | "EQUB";
type RequestDetails = {
  registrationRequestId: string;
  productCode: string;
  workspaceName: string;
  description: string | null;
  administratorName: string;
  administratorPhone: string;
  status: string;
};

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
  }) as RequestDetails | null;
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
    administrator: { name: request.administratorName, phone: loginPhone },
  } satisfies Prisma.InputJsonValue;

  // Free this pending registration's reserved EQUB name and phone inside the
  // same transaction before creating its workspace. Rollback restores PENDING.
  await tx.platformRegistrationRequest.update({
    where: { registrationRequestId },
    data: { status: "APPROVED", reviewedAt: new Date(), reviewNotes: `Approved as ${tenantCode}.`, passwordHash: null },
  });
  if (product === "EQUB") {
    await tx.$queryRaw`SELECT set_config('app.equb_approval_request_id', ${registrationRequestId}, true)`;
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
    // The registered administrator is also the EDIR secretary and belongs in
    // the membership register from the moment the registration is approved.
    const existing = await tx.platformUserAccount.findFirst({
      where: { phone: loginPhone },
      select: { userId: true, givenName: true, loginIdentifier: true, accountStatus: true },
    });
    if (existing && existing.accountStatus !== "ACTIVE")
      throw new ConflictException(
        "This number belongs to an account that is not active. Ask a platform administrator to review it.",
      );
    // Their name belongs to them, so registering an organization does not rewrite
    // it; it only fills one in where the account has none.
    const secretary = existing
      ? await tx.platformUserAccount.update({
          where: { userId: existing.userId },
          data: {
            ...(existing.givenName ? {} : { givenName: request.administratorName }),
            ...(existing.loginIdentifier ? {} : { loginIdentifier: loginPhone }),
          },
          select: { userId: true },
        })
      : await tx.platformUserAccount.create({
          data: {
            givenName: request.administratorName,
            phone: loginPhone,
            loginIdentifier: loginPhone,
            accountStatus: "ACTIVE",
          },
          select: { userId: true },
        });
    // EDIR membership rows are tenant-scoped. Link the secretary to the new
    // tenant before inserting the membership so the database scope trigger can
    // verify that this account belongs to the organization.
    const tenantAccess = await tx.platformTenantAccess.findFirst({
      where: { tenantId, userId: secretary.userId },
      select: { tenantAccessId: true },
    });
    if (!tenantAccess) {
      await tx.platformTenantAccess.create({
        data: {
          tenantId,
          userId: secretary.userId,
          accessStatus: "ACTIVE",
          grantedByUserId: actorUserId,
        },
      });
    }
    const membership = await tx.edirMembership.create({
      data: {
        tenantId,
        edirWorkspaceId: workspaceId,
        userId: secretary.userId,
        memberNumber: "1",
        currentStatus: "ACTIVE",
        memberRole: "SECRETARY",
        joinDate: utcDayStart(new Date()),
      },
      select: { edirMembershipId: true },
    });
    await tx.edirMembershipHistory.create({
      data: {
        tenantId,
        edirMembershipId: membership.edirMembershipId,
        status: "ACTIVE",
        effectiveFrom: utcDayStart(new Date()),
        changedByUserId: actorUserId,
      },
    });
    await tx.edirRuleVersion.create({
      data: {
        tenantId,
        edirWorkspaceId: workspaceId,
        versionNo: 1,
        effectiveFrom: utcDayStart(new Date()),
        status: "ACTIVE",
        rulePayload: registrationRules as unknown as Prisma.InputJsonValue,
        createdByUserId: actorUserId,
      },
    });
  } else {
    const workspace = await tx.equbWorkspace.create({
      data: { tenantId, name: request.workspaceName, status: "ACTIVE", profileJson: profile },
      select: { equbWorkspaceId: true, organizationCode: true },
    });
    workspaceId = workspace.equbWorkspaceId;
    workspaceCode = workspace.organizationCode;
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
