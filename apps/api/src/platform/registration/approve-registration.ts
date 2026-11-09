import { ConflictException, NotFoundException } from "@nestjs/common";
import { Prisma } from "@biquedir/database";
import { randomUUID } from "node:crypto";
import { registrationRules, utcDayStart } from "../../edir/rules/registration-rules.js";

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

function normalizedPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("0") ? `+251${digits.slice(1)}` : `+${digits}`;
}

function phoneUsername(phone: string) {
  return normalizedPhone(phone).replace(/\D/g, "");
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
  const username = phoneUsername(request.administratorPhone);
  const loginPhone = normalizedPhone(request.administratorPhone);
  const duplicate = await tx.authUser.findFirst({ where: { username }, select: { id: true } });
  const duplicatePlatformAccount = await tx.platformUserAccount.findUnique({ where: { loginIdentifier: loginPhone }, select: { userId: true } });
  if (duplicate || duplicatePlatformAccount) throw new ConflictException("An account already uses this phone number.");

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
    await tx.$queryRaw`SELECT set_config('app.edir_approval_request_id', ${registrationRequestId}, true)`;
    let workspace;
    try {
      workspace = await tx.edirWorkspace.create({
        data: { tenantId, name: request.workspaceName, status: "ACTIVE", profileJson: profile },
        select: { edirWorkspaceId: true, organizationCode: true },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("This EDIR name or administrator phone number is already in use. Delete or reject the duplicate request and ask the organization to register again.");
      }
      throw error;
    }
    workspaceId = workspace.edirWorkspaceId;
    workspaceCode = workspace.organizationCode;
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
    let workspace;
    try {
      workspace = await tx.equbWorkspace.create({
        data: { tenantId, name: request.workspaceName, status: "ACTIVE", profileJson: profile },
        select: { equbWorkspaceId: true, organizationCode: true },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("An EQUB with this name or administrator phone number already exists.");
      }
      throw error;
    }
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
