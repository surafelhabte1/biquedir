import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Patch,
  Param,
  Post,
  Body,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { auth, authorizeSelectedPlatformContext, Permissions } from "@biquedir/auth";
import { Prisma, prisma, withTenantTransaction } from "@biquedir/database";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { EdirValidation, EqubValidation } from "@biquedir/validation";
import { generateOrganizationCode } from "./workspace-code.js";
import { approveRegistration } from "../registration/approve-registration.js";
import { registrationRules, utcDayStart } from "../../edir/rules/registration-rules.js";

type Request = { headers: IncomingHttpHeaders };
type Product = "EDIR" | "EQUB";

function workspaceContact(product: Product, value: unknown) {
  const parsed = product === "EDIR"
    ? EdirValidation.WorkspaceProfileSchema.safeParse(value)
    : EqubValidation.ProfileSchema.safeParse(value);
  if (!parsed.success) return {};
  return {
    description: parsed.data.description,
    administratorName: parsed.data.administrator?.name,
    administratorPhone: parsed.data.administrator?.phone,
  };
}

@Controller("api/platform/workspaces")
export class PlatformWorkspaceManagementController {
  private async actor(request: Request) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      await authorizeSelectedPlatformContext(session.user.id);
    } catch (error) {
      if (error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
    const account = await prisma.platformUserAccount.findUnique({
      where: { authUserId: session.user.id },
      select: { userId: true, accountStatus: true },
    });
    if (!account || account.accountStatus !== "ACTIVE") throw new ForbiddenException();
    return account.userId;
  }

  private product(value: string): Product {
    if (value !== "EDIR" && value !== "EQUB") throw new BadRequestException("Product must be EDIR or EQUB.");
    return value;
  }

  private validUuid(value: string) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }

  private async createWorkspaceInTenant(
    tx: Prisma.TransactionClient,
    actorUserId: string,
    product: Product,
    tenant: { tenantId: string; name: string; tenantCode: string },
    name: string,
    profile: Prisma.InputJsonValue,
  ) {
    const { tenantId } = tenant;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${product + "_WORKSPACE:" + tenantId}, 0))::text`;
    const organizationCode = await generateOrganizationCode(tx, product);
    let row;
    try {
      row = product === "EDIR"
        ? await tx.edirWorkspace.create({ data: { tenantId, name, organizationCode, status: "ACTIVE", profileJson: profile }, select: { edirWorkspaceId: true, name: true, organizationCode: true, status: true, createdAt: true } })
        : await tx.equbWorkspace.create({ data: { tenantId, name, organizationCode, status: "ACTIVE", profileJson: profile }, select: { equbWorkspaceId: true, name: true, organizationCode: true, status: true, createdAt: true } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException(`An ${product} with this name or administrator phone number already exists.`);
      }
      throw error;
    }
    const id = product === "EDIR" ? (row as { edirWorkspaceId: string }).edirWorkspaceId : (row as { equbWorkspaceId: string }).equbWorkspaceId;
    if (product === "EDIR") {
      await tx.edirRuleVersion.create({
        data: {
          tenantId,
          edirWorkspaceId: id,
          versionNo: 1,
          effectiveFrom: utcDayStart(new Date()),
          status: "ACTIVE",
          rulePayload: registrationRules as unknown as Prisma.InputJsonValue,
          createdByUserId: actorUserId,
        },
      });
    }
    await tx.auditAuditEvent.create({
      data: {
        tenantId,
        actorUserId,
        effectiveActorUserId: actorUserId,
        domain: product,
        resourceType: `${product}_WORKSPACE`,
        resourceId: id,
        action: `${product}_WORKSPACE_CREATED_BY_PLATFORM`,
        correlationId: randomUUID(),
        contextJson: { source: "platform-admin", tenantCode: tenant.tenantCode },
      },
    });
    return {
      id,
      tenantId,
      tenantName: tenant.name,
      tenantCode: tenant.tenantCode,
      name: row.name,
      organizationCode: row.organizationCode ?? undefined,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      ...workspaceContact(product, profile),
    };
  }

  @Get(":product")
  @Header("Cache-Control", "no-store")
  async list(@Req() request: Request, @Param("product") value: string) {
    await this.actor(request);
    const product = this.product(value);
    const tenantRows = await prisma.platformTenant.findMany({
      select: { tenantId: true, tenantType: true, edirWorkspaceCapacity: true, name: true, tenantCode: true, lifecycleStatus: true },
      orderBy: { name: "asc" },
    });
    const tenants: { tenantId: string; name: string; tenantCode: string; canCreate: boolean; capacity: number | null; workspaceCount: number }[] = [];
    const workspaces: { id: string; tenantId: string; tenantName: string; tenantCode: string; name: string; organizationCode?: string; status: string; createdAt: string; description?: string; administratorName?: string; administratorPhone?: string }[] = [];

    for (const tenant of tenantRows) {
      if (tenant.tenantType !== product || tenant.lifecycleStatus === "DECOMMISSIONED") continue;
      const result = await withTenantTransaction(tenant.tenantId, async (tx) => {
        if (product === "EDIR") {
          const rows = await tx.edirWorkspace.findMany({
            where: { tenantId: tenant.tenantId, status: { not: "DECOMMISSIONED" } },
            select: { edirWorkspaceId: true, name: true, organizationCode: true, status: true, createdAt: true, profileJson: true },
            orderBy: { createdAt: "desc" },
          });
          return {
            entitled: tenant.lifecycleStatus === "ACTIVE",
            canCreate: tenant.lifecycleStatus === "ACTIVE",
            capacity: tenant.edirWorkspaceCapacity,
            workspaceCount: rows.length,
            rows: rows.map((row) => ({ id: row.edirWorkspaceId, name: row.name, organizationCode: row.organizationCode ?? undefined, status: row.status, createdAt: row.createdAt.toISOString(), ...workspaceContact("EDIR", row.profileJson) })),
          };
        }
        const rows = await tx.equbWorkspace.findMany({
          where: { tenantId: tenant.tenantId, status: { not: "DECOMMISSIONED" } },
          select: { equbWorkspaceId: true, name: true, organizationCode: true, status: true, createdAt: true, profileJson: true },
          orderBy: { createdAt: "desc" },
        });
        return {
          entitled: tenant.lifecycleStatus === "ACTIVE",
          canCreate: tenant.lifecycleStatus === "ACTIVE",
          capacity: null,
          workspaceCount: rows.length,
          rows: rows.map((row) => ({ id: row.equbWorkspaceId, name: row.name, organizationCode: row.organizationCode ?? undefined, status: row.status, createdAt: row.createdAt.toISOString(), ...workspaceContact("EQUB", row.profileJson) })),
        };
      });
      if (result.entitled) tenants.push({ tenantId: tenant.tenantId, name: tenant.name, tenantCode: tenant.tenantCode, canCreate: result.canCreate, capacity: result.capacity, workspaceCount: result.workspaceCount });
      workspaces.push(...result.rows.map((row) => ({ ...row, tenantId: tenant.tenantId, tenantName: tenant.name, tenantCode: tenant.tenantCode })));
    }
    const registrationRequests = await prisma.platformRegistrationRequest.findMany({
      where: { productCode: product, status: "PENDING" },
      select: {
        registrationRequestId: true,
        workspaceName: true,
        description: true,
        administratorName: true,
        administratorPhone: true,
        submittedAt: true,
      },
      orderBy: { submittedAt: "desc" },
    });
    return {
      tenants,
      workspaces,
      registrationRequests: registrationRequests.map((request) => ({
        id: request.registrationRequestId,
        name: request.workspaceName,
        description: request.description ?? undefined,
        administratorName: request.administratorName,
        administratorPhone: request.administratorPhone,
        status: "PENDING",
        submittedAt: request.submittedAt.toISOString(),
      })),
    };
  }

  @Post(":product/registrations/:requestId/approve")
  @Header("Cache-Control", "no-store")
  async approveRegistrationRequest(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("requestId") requestId: string,
  ) {
    const actorUserId = await this.actor(request);
    const product = this.product(value);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
      throw new BadRequestException("Invalid registration request.");
    }
    return prisma.$transaction((tx) => approveRegistration(tx, actorUserId, product, requestId));
  }

  @Patch(":product/registrations/:requestId/status")
  @Header("Cache-Control", "no-store")
  async changeRegistrationStatus(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("requestId") requestId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    const product = this.product(value);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new BadRequestException("Invalid registration request.");
    if (!body || typeof body !== "object" || (body as Record<string, unknown>).status !== "REJECTED") {
      throw new BadRequestException("A pending registration can only be rejected or approved.");
    }
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT registration_request_id FROM platform.registration_request WHERE registration_request_id=${requestId}::uuid AND product_code=${product} FOR UPDATE`;
      const result = await tx.platformRegistrationRequest.updateMany({
        where: { registrationRequestId: requestId, productCode: product, status: "PENDING" },
        data: { status: "REJECTED", reviewedAt: new Date(), reviewNotes: "Rejected by platform administration.", passwordHash: null },
      });
      if (result.count !== 1) throw new ConflictException("This registration has already been reviewed.");
      await tx.auditAuditEvent.create({
        data: {
          actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
          resourceType: "REGISTRATION_REQUEST", resourceId: requestId,
          action: `${product}_REGISTRATION_REJECTED`, correlationId: randomUUID(),
          contextJson: {},
        },
      });
      return { requestId, status: "REJECTED" };
    });
  }

  @Delete(":product/registrations/:requestId")
  @Header("Cache-Control", "no-store")
  async deletePendingRegistration(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("requestId") requestId: string,
  ) {
    const actorUserId = await this.actor(request);
    const product = this.product(value);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new BadRequestException("Invalid registration request.");
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT registration_request_id FROM platform.registration_request WHERE registration_request_id=${requestId}::uuid AND product_code=${product} FOR UPDATE`;
      const result = await tx.platformRegistrationRequest.deleteMany({
        where: { registrationRequestId: requestId, productCode: product, status: "PENDING" },
      });
      if (result.count !== 1) throw new ConflictException("Only pending registration requests can be deleted.");
      await tx.auditAuditEvent.create({
        data: {
          actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
          resourceType: "REGISTRATION_REQUEST", resourceId: requestId,
          action: `${product}_REGISTRATION_REQUEST_DELETED`, correlationId: randomUUID(),
          contextJson: {},
        },
      });
      return { requestId, deleted: true };
    });
  }

  @Patch(":product/workspaces/:tenantId/:workspaceId/status")
  @Header("Cache-Control", "no-store")
  async changeWorkspaceStatus(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("tenantId") tenantId: string,
    @Param("workspaceId") workspaceId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    const product = this.product(value);
    if (!this.validUuid(tenantId) || !this.validUuid(workspaceId)) throw new BadRequestException("Invalid organization.");
    const status = body && typeof body === "object" ? (body as Record<string, unknown>).status : undefined;
    if (status !== "ACTIVE" && status !== "SUSPENDED") throw new BadRequestException("Status must be ACTIVE or SUSPENDED.");
    return withTenantTransaction(tenantId, async (tx) => {
      let currentStatus: string | undefined;
      if (product === "EDIR") {
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspaceId}::uuid FOR UPDATE`;
        currentStatus = (await tx.edirWorkspace.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId }, select: { status: true } }))?.status;
      } else {
        await tx.$queryRaw`SELECT equb_workspace_id FROM equb.workspace WHERE tenant_id=${tenantId}::uuid AND equb_workspace_id=${workspaceId}::uuid FOR UPDATE`;
        currentStatus = (await tx.equbWorkspace.findFirst({ where: { tenantId, equbWorkspaceId: workspaceId }, select: { status: true } }))?.status;
      }
      if (!currentStatus) throw new NotFoundException("Organization not found.");
      if (currentStatus === "DECOMMISSIONED") throw new ConflictException("A deleted organization cannot be reactivated.");
      if (currentStatus === status) throw new ConflictException(`Organization is already ${status.toLowerCase()}.`);
      if (product === "EDIR" && status === "ACTIVE") {
        const activeRule = await tx.edirRuleVersion.findFirst({
          where: { tenantId, edirWorkspaceId: workspaceId, status: "ACTIVE" },
          select: { edirRuleVersionId: true },
        });
        if (!activeRule && currentStatus === "SETUP") {
          const versions = await tx.edirRuleVersion.count({ where: { tenantId, edirWorkspaceId: workspaceId } });
          if (versions) throw new ConflictException("This EDIR has historical rules but no active rule version. Resolve its registration rules before activation.");
          await tx.edirRuleVersion.create({
            data: {
              tenantId, edirWorkspaceId: workspaceId, versionNo: 1, effectiveFrom: utcDayStart(new Date()), status: "ACTIVE",
              rulePayload: registrationRules as unknown as Prisma.InputJsonValue,
              createdByUserId: actorUserId,
            },
          });
        } else if (!activeRule) {
          throw new ConflictException("This EDIR has no active registration rules and cannot be reactivated.");
        }
      }
      if (product === "EDIR") await tx.edirWorkspace.update({ where: { edirWorkspaceId: workspaceId }, data: { status: status as string, updatedAt: new Date() } });
      else await tx.equbWorkspace.update({ where: { equbWorkspaceId: workspaceId }, data: { status: status as string, updatedAt: new Date() } });
      await tx.auditAuditEvent.create({
        data: {
          tenantId, actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
          resourceType: `${product}_WORKSPACE`, resourceId: workspaceId,
          action: `${product}_WORKSPACE_${status}`, correlationId: randomUUID(),
          contextJson: { priorStatus: currentStatus, status },
        },
      });
      return { tenantId, workspaceId, status };
    });
  }

  @Delete(":product/workspaces/:tenantId/:workspaceId")
  @Header("Cache-Control", "no-store")
  async deleteWorkspace(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("tenantId") tenantId: string,
    @Param("workspaceId") workspaceId: string,
  ) {
    const actorUserId = await this.actor(request);
    const product = this.product(value);
    if (!this.validUuid(tenantId) || !this.validUuid(workspaceId)) throw new BadRequestException("Invalid organization.");
    return withTenantTransaction(tenantId, async (tx) => {
      await tx.$queryRaw`SELECT tenant_id FROM platform.tenant WHERE tenant_id=${tenantId}::uuid FOR UPDATE`;
      const tenant = await tx.platformTenant.findFirst({ where: { tenantId, tenantType: product }, select: { lifecycleStatus: true } });
      if (!tenant) throw new NotFoundException("Organization not found.");
      let currentStatus: string | undefined;
      if (product === "EDIR") {
        await tx.$queryRaw`SELECT edir_workspace_id FROM edir.workspace WHERE tenant_id=${tenantId}::uuid AND edir_workspace_id=${workspaceId}::uuid FOR UPDATE`;
        currentStatus = (await tx.edirWorkspace.findFirst({ where: { tenantId, edirWorkspaceId: workspaceId }, select: { status: true } }))?.status;
        if (currentStatus && currentStatus !== "DECOMMISSIONED") await tx.edirWorkspace.update({ where: { edirWorkspaceId: workspaceId }, data: { status: "DECOMMISSIONED", updatedAt: new Date() } });
      } else {
        await tx.$queryRaw`SELECT equb_workspace_id FROM equb.workspace WHERE tenant_id=${tenantId}::uuid AND equb_workspace_id=${workspaceId}::uuid FOR UPDATE`;
        currentStatus = (await tx.equbWorkspace.findFirst({ where: { tenantId, equbWorkspaceId: workspaceId }, select: { status: true } }))?.status;
        if (currentStatus && currentStatus !== "DECOMMISSIONED") await tx.equbWorkspace.update({ where: { equbWorkspaceId: workspaceId }, data: { status: "DECOMMISSIONED", updatedAt: new Date() } });
      }
      if (!currentStatus) throw new NotFoundException("Organization not found.");
      if (currentStatus === "DECOMMISSIONED") throw new ConflictException("Organization is already deleted.");
      const remainingWorkspaces = product === "EDIR"
        ? await tx.edirWorkspace.count({ where: { tenantId, status: { not: "DECOMMISSIONED" } } })
        : await tx.equbWorkspace.count({ where: { tenantId, status: { not: "DECOMMISSIONED" } } });
      const tenantDecommissioned = remainingWorkspaces === 0;
      if (tenantDecommissioned) {
        await tx.platformTenant.update({ where: { tenantId }, data: { lifecycleStatus: "DECOMMISSIONED", updatedAt: new Date() } });
      }
      await tx.auditAuditEvent.create({
        data: {
          tenantId, actorUserId, effectiveActorUserId: actorUserId, domain: "PLATFORM",
          resourceType: `${product}_WORKSPACE`, resourceId: workspaceId,
          action: `${product}_WORKSPACE_DECOMMISSIONED`, correlationId: randomUUID(),
          contextJson: { priorStatus: currentStatus, tenantDecommissioned, remainingWorkspaces },
        },
      });
      return { tenantId, workspaceId, deleted: true, removedFromDirectory: true };
    });
  }

  @Patch(":product/entitlements/:tenantId")
  @Header("Cache-Control", "no-store")
  async updateEdirCapacity(
    @Req() request: Request,
    @Param("product") value: string,
    @Param("tenantId") tenantId: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    if (this.product(value) !== "EDIR") throw new BadRequestException("Capacity can only be configured for EDIR.");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) throw new BadRequestException("Invalid organization.");
    if (!body || typeof body !== "object") throw new BadRequestException();
    const capacity = (body as Record<string, unknown>).capacity;
    if (typeof capacity !== "number" || !Number.isSafeInteger(capacity) || capacity < 0 || capacity > 100000) {
      throw new BadRequestException("Capacity must be a whole number between 0 and 100,000.");
    }

    return withTenantTransaction(tenantId, async (tx) => {
      const now = new Date();
      const tenant = await tx.platformTenant.findFirst({
        where: { tenantId, tenantType: "EDIR", lifecycleStatus: "ACTIVE" },
        select: { tenantId: true, tenantCode: true, edirWorkspaceCapacity: true },
      });
      if (!tenant) throw new BadRequestException("The selected organization is not an active EDIR tenant.");

      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"EDIR_WORKSPACE:" + tenantId}, 0))::text`;
      const workspaceCount = await tx.edirWorkspace.count({ where: { tenantId } });
      if (capacity < workspaceCount) {
        throw new ConflictException(`Capacity cannot be lower than the ${workspaceCount} existing EDIR workspace(s).`);
      }
      await tx.platformTenant.update({
        where: { tenantId },
        data: { edirWorkspaceCapacity: capacity },
      });
      await tx.auditAuditEvent.create({
        data: {
          tenantId,
          actorUserId,
          effectiveActorUserId: actorUserId,
          domain: "PLATFORM",
          resourceType: "TENANT",
          resourceId: tenantId,
          action: "EDIR_WORKSPACE_CAPACITY_CHANGED",
          correlationId: randomUUID(),
          contextJson: { tenantCode: tenant.tenantCode, capacity, workspaceCount },
        },
      });
      return { tenantId, capacity, workspaceCount };
    });
  }

  @Post(":product")
  @Header("Cache-Control", "no-store")
  async create(
    @Req() request: Request,
    @Param("product") value: string,
    @Body() body: unknown,
  ) {
    const actorUserId = await this.actor(request);
    const product = this.product(value);
    if (!body || typeof body !== "object") throw new BadRequestException();
    const input = body as Record<string, unknown>;
    const tenantId = typeof input.tenantId === "string" ? input.tenantId : "";
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (tenantId && !this.validUuid(tenantId)) {
      throw new BadRequestException("Choose an organization and enter a name between 2 and 200 characters.");
    }
    const parsed = product === "EDIR"
      ? EdirValidation.WorkspaceCreate.safeParse({ name, profile: input.profile })
      : EqubValidation.CreateWorkspaceSchema.safeParse({ name, profile: input.profile });
    if (!parsed.success) throw new BadRequestException(`${product} and admin names must be 2–200 characters. Phone must use 09/07 plus 8 digits, or +2517/+2519 plus 8 digits. Description is optional and limited to 1000 characters.`);
    const profile = parsed.data.profile;

    if (tenantId) {
      return withTenantTransaction(tenantId, async (tx) => {
        const tenant = await tx.platformTenant.findFirst({
          where: { tenantId, tenantType: product, lifecycleStatus: "ACTIVE" },
          select: { tenantId: true, tenantType: true, name: true, tenantCode: true },
        });
        if (!tenant) throw new BadRequestException(`The selected organization is not an active ${product} tenant.`);
        return this.createWorkspaceInTenant(tx, actorUserId, product, tenant, name, profile);
      });
    }

    const newTenantId = randomUUID();
    const profileDetails = profile as { description?: string; administrator?: { phone?: string } };
    const tenantCode = `${product}-PLATFORM-${newTenantId.toUpperCase()}`;
    return prisma.$transaction(async (tx) => {
      const tenant = await tx.platformTenant.create({
        data: {
          tenantId: newTenantId,
          tenantCode,
          tenantType: product,
          edirWorkspaceCapacity: product === "EDIR" ? 1 : null,
          name,
          description: profileDetails.description ?? null,
          contactInformation: profileDetails.administrator?.phone ?? null,
          lifecycleStatus: "ACTIVE",
        },
        select: { tenantId: true, name: true, tenantCode: true },
      });
      await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenant.tenantId}, true)`;
      return this.createWorkspaceInTenant(tx, actorUserId, product, tenant, name, profile);
    });
  }
}
