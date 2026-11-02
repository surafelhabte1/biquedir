import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Patch,
  Param,
  Post,
  Body,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { auth, authorizeSelectedPlatformContext, Permissions } from "@biquedir/auth";
import { prisma, withTenantTransaction } from "@biquedir/database";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { hasWorkspaceCapacity } from "../../edir/workspace/workspace-capacity.js";

type Request = { headers: IncomingHttpHeaders };
type Product = "EDIR" | "EQUB";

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

  @Get(":product")
  @Header("Cache-Control", "no-store")
  async list(@Req() request: Request, @Param("product") value: string) {
    await this.actor(request);
    const product = this.product(value);
    const now = new Date();
    const tenantRows = await prisma.platformTenant.findMany({
      select: { tenantId: true, name: true, tenantCode: true, lifecycleStatus: true },
      orderBy: { name: "asc" },
    });
    const tenants: { tenantId: string; name: string; tenantCode: string; canCreate: boolean; capacity: number | null; workspaceCount: number }[] = [];
    const workspaces: { id: string; tenantId: string; tenantName: string; tenantCode: string; name: string; status: string; createdAt: string }[] = [];

    for (const tenant of tenantRows) {
      const result = await withTenantTransaction(tenant.tenantId, async (tx) => {
        const access = await tx.platformTenantProductAccess.findFirst({
          where: {
            tenantId: tenant.tenantId,
            productCode: product,
            enabled: true,
            effectiveFrom: { lte: now },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
          },
          select: { tenantProductAccessId: true, edirWorkspaceCapacity: true },
        });
        if (product === "EDIR") {
          const rows = await tx.edirWorkspace.findMany({
            where: { tenantId: tenant.tenantId },
            select: { edirWorkspaceId: true, name: true, status: true, createdAt: true },
            orderBy: { createdAt: "desc" },
          });
          return {
            entitled: !!access && tenant.lifecycleStatus === "ACTIVE",
            canCreate: !!access && tenant.lifecycleStatus === "ACTIVE" && await hasWorkspaceCapacity(tx, tenant.tenantId, now),
            capacity: access?.edirWorkspaceCapacity ?? null,
            workspaceCount: rows.length,
            rows: rows.map((row) => ({ id: row.edirWorkspaceId, name: row.name, status: row.status, createdAt: row.createdAt.toISOString() })),
          };
        }
        const rows = await tx.equbWorkspace.findMany({
          where: { tenantId: tenant.tenantId },
          select: { equbWorkspaceId: true, name: true, status: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        });
        return {
          entitled: !!access && tenant.lifecycleStatus === "ACTIVE",
          canCreate: !!access && tenant.lifecycleStatus === "ACTIVE",
          capacity: null,
          workspaceCount: rows.length,
          rows: rows.map((row) => ({ id: row.equbWorkspaceId, name: row.name, status: row.status, createdAt: row.createdAt.toISOString() })),
        };
      });
      if (result.entitled) tenants.push({ tenantId: tenant.tenantId, name: tenant.name, tenantCode: tenant.tenantCode, canCreate: result.canCreate, capacity: result.capacity, workspaceCount: result.workspaceCount });
      workspaces.push(...result.rows.map((row) => ({ ...row, tenantId: tenant.tenantId, tenantName: tenant.name, tenantCode: tenant.tenantCode })));
    }
    return { tenants, workspaces };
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
        where: { tenantId, lifecycleStatus: "ACTIVE" },
        select: { tenantId: true, tenantCode: true },
      });
      if (!tenant) throw new BadRequestException("The selected organization is not active.");
      const accessWhere = {
        tenantId,
        productCode: "EDIR",
        enabled: true,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      };
      const entitlements = await tx.platformTenantProductAccess.findMany({
        where: accessWhere,
        select: { tenantProductAccessId: true },
      });
      if (!entitlements.length) throw new ForbiddenException("EDIR is not enabled for this organization.");

      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"EDIR_WORKSPACE:" + tenantId}, 0))::text`;
      const workspaceCount = await tx.edirWorkspace.count({ where: { tenantId } });
      if (capacity < workspaceCount) {
        throw new ConflictException(`Capacity cannot be lower than the ${workspaceCount} existing EDIR workspace(s).`);
      }
      await tx.platformTenantProductAccess.updateMany({ where: accessWhere, data: { edirWorkspaceCapacity: capacity } });
      await tx.auditAuditEvent.create({
        data: {
          tenantId,
          actorUserId,
          effectiveActorUserId: actorUserId,
          domain: "PLATFORM",
          resourceType: "TENANT_PRODUCT_ACCESS",
          resourceId: entitlements[0]!.tenantProductAccessId,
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
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId) || name.length < 2 || name.length > 200) {
      throw new BadRequestException("Choose an organization and enter a name between 2 and 200 characters.");
    }
    const profile = product === "EQUB" ? {
      ...(typeof input.description === "string" && input.description.trim() ? { description: input.description.trim().slice(0, 1000) } : {}),
      ...(typeof input.venue === "string" && input.venue.trim() ? { venue: input.venue.trim().slice(0, 300) } : {}),
      ...(typeof input.sessionSchedule === "string" && input.sessionSchedule.trim() ? { sessionSchedule: input.sessionSchedule.trim().slice(0, 500) } : {}),
    } : {};

    return withTenantTransaction(tenantId, async (tx) => {
      const now = new Date();
      const tenant = await tx.platformTenant.findFirst({
        where: { tenantId, lifecycleStatus: "ACTIVE" },
        select: { tenantId: true, name: true, tenantCode: true },
      });
      if (!tenant) throw new BadRequestException("The selected organization is not active.");
      const access = await tx.platformTenantProductAccess.findFirst({
        where: {
          tenantId,
          productCode: product,
          enabled: true,
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        },
        select: { tenantProductAccessId: true },
      });
      if (!access) throw new ForbiddenException("This product is not enabled for the selected organization.");

      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${product + "_WORKSPACE:" + tenantId}, 0))::text`;
      if (product === "EDIR" && !(await hasWorkspaceCapacity(tx, tenantId, now))) {
        throw new ConflictException("EDIR workspace capacity is exhausted for this organization.");
      }

      const row = product === "EDIR"
        ? await tx.edirWorkspace.create({ data: { tenantId, name, status: "SETUP", profileJson: {} }, select: { edirWorkspaceId: true, name: true, status: true, createdAt: true } })
        : await tx.equbWorkspace.create({ data: { tenantId, name, status: "ACTIVE", profileJson: profile }, select: { equbWorkspaceId: true, name: true, status: true, createdAt: true } });
      const id = product === "EDIR" ? (row as { edirWorkspaceId: string }).edirWorkspaceId : (row as { equbWorkspaceId: string }).equbWorkspaceId;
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
        status: row.status,
        createdAt: row.createdAt.toISOString(),
      };
    });
  }
}
