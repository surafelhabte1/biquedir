import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { Authorization, Permissions, TenantContext } from "@biquedir/auth";
import { withTenantTransaction, type TenantTransaction } from "@biquedir/database";
import { SharedValidation } from "@biquedir/validation";
import { assertEqubCycleMembership } from "../../equb/workspace/cycle-access.js";
import { AuthenticationRequiredError, resolveAuthenticatedTenantRequest, resolveAuthorizedRequest } from "../identity-access/authenticated-request.js";
import { BylawService } from "./bylaw.service.js";

type Request = { headers: IncomingHttpHeaders };
type Product = "EDIR" | "EQUB";

const PERM_READ: Record<Product, string> = { EDIR: "EDIR_BYLAW_READ", EQUB: "EQUB_CYCLE_READ" };
const PERM_WRITE: Record<Product, string> = { EDIR: "EDIR_RULES_CONFIGURE", EQUB: "EQUB_CYCLE_CONFIGURE" };

@Controller([
  "api/edir/tenants/:tenantId/workspaces/:workspaceId/rules",
  "api/equb/tenants/:tenantId/workspaces/:workspaceId/rules",
])
export class BylawController {
  private readonly svc = new BylawService();

  private resolveProduct(req: Request): Product {
    const r = req as unknown as { url?: string; originalUrl?: string; path?: string };
    const url = r.originalUrl ?? r.url ?? r.path ?? "";
    if (url.includes("/edir/")) return "EDIR";
    if (url.includes("/equb/")) return "EQUB";
    throw new ForbiddenException();
  }

  private async auth<T>(
    req: Request, tenantId: string, workspaceId: string, perm: string,
    work: (tx: TenantTransaction, tenant: string, actor: string) => Promise<T>,
  ): Promise<T> {
    const product = this.resolveProduct(req);
    const headers = fromNodeHeaders(req.headers);
    const now = new Date();
    if (product === "EQUB") {
      if (!SharedValidation.UuidSchema.safeParse(workspaceId).success) throw new ForbiddenException();
      try {
        const resolved = await resolveAuthenticatedTenantRequest(headers, tenantId, now);
        return await withTenantTransaction(resolved.tenant.tenantId, async (tx) => {
          const cycle = await tx.equbCycle.findFirst({
            where: { tenantId: resolved.tenant.tenantId, equbCycleId: workspaceId },
            select: { equbWorkspaceId: true },
          });
          if (!cycle) throw new ForbiddenException();

          const user = await tx.platformUserAccount.findUnique({
            where: { userId: resolved.tenant.userId },
            select: { accountStatus: true, authUserId: true },
          });
          const tenant = await tx.platformTenant.findFirst({
            where: { tenantId: resolved.tenant.tenantId, lifecycleStatus: "ACTIVE" },
            select: { tenantId: true },
          });
          if (!tenant || user?.accountStatus !== "ACTIVE" || user.authUserId !== resolved.authUserId)
            throw new Permissions.AuthorizationDeniedError();

          const authorizationRequest = {
            permissionCode: perm,
            domainScope: "EQUB" as const,
            productCode: "EQUB" as const,
            resourceType: "EQUB_WORKSPACE",
            resourceId: cycle.equbWorkspaceId,
          };
          await Authorization.authorizeTenantOperation(resolved.tenant, authorizationRequest, now, tx);
          await assertEqubCycleMembership(tx, tenant.tenantId, resolved.tenant.userId, cycle.equbWorkspaceId, workspaceId);
          return work(tx, tenant.tenantId, resolved.tenant.userId);
        });
      } catch (error) {
        if (error instanceof AuthenticationRequiredError) throw new UnauthorizedException();
        if (error instanceof Permissions.AuthorizationDeniedError || error instanceof TenantContext.TenantContextResolutionError)
          throw new ForbiddenException();
        throw error;
      }
    }
    const request = {
      permissionCode: perm,
      domainScope: product as "EDIR" | "EQUB",
      productCode: product as "EDIR" | "EQUB",
      resourceType: product === "EDIR" ? "EDIR_WORKSPACE" : "EQUB_WORKSPACE",
      resourceId: workspaceId,
    };
    try {
      const resolved = await resolveAuthorizedRequest(headers, tenantId, request, now);
      return await withTenantTransaction(resolved.tenant.tenantId, async (tx) => {
        const user = await tx.platformUserAccount.findUnique({
          where: { userId: resolved.tenant.userId },
          select: { accountStatus: true, authUserId: true },
        });
        const tenant = await tx.platformTenant.findFirst({
          where: { tenantId: resolved.tenant.tenantId, lifecycleStatus: "ACTIVE" },
          select: { tenantId: true },
        });
        if (!tenant || user?.accountStatus !== "ACTIVE" || user.authUserId !== resolved.authUserId)
          throw new Permissions.AuthorizationDeniedError();
        await Authorization.authorizeTenantOperation(resolved.tenant, request, now, tx);
        if (!SharedValidation.UuidSchema.safeParse(workspaceId).success) throw new ForbiddenException();
        return work(tx, resolved.tenant.tenantId, resolved.tenant.userId);
      });
    } catch (error) {
      if (error instanceof AuthenticationRequiredError) throw new UnauthorizedException();
      if (error instanceof Permissions.AuthorizationDeniedError || error instanceof TenantContext.TenantContextResolutionError)
        throw new ForbiddenException();
      throw error;
    }
  }

  @Get()
  @Header("Cache-Control", "no-store")
  current(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string) {
    const prod = this.resolveProduct(r);
    return this.auth(r, t, w, PERM_READ[prod], async (tx, tenant) =>
      (await this.svc.current(tx, tenant, prod, w)) ?? { documentId: null },
    );
  }

  @Get("versions")
  @Header("Cache-Control", "no-store")
  versions(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string) {
    const prod = this.resolveProduct(r);
    return this.auth(r, t, w, PERM_READ[prod], (tx, tenant) => this.svc.listVersions(tx, tenant, prod, w));
  }

  @Get("versions/:versionId")
  @Header("Cache-Control", "no-store")
  version(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Param("versionId") v: string) {
    const prod = this.resolveProduct(r);
    return this.auth(r, t, w, PERM_READ[prod], (tx, tenant) => this.svc.getVersion(tx, tenant, prod, w, v));
  }

  @Get("compare")
  @Header("Cache-Control", "no-store")
  compare(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Query("from") from: string, @Query("to") to: string) {
    const prod = this.resolveProduct(r);
    return this.auth(r, t, w, PERM_READ[prod], (tx, tenant) => this.svc.compare(tx, tenant, prod, w, from, to));
  }

  @Get("template")
  @Header("Cache-Control", "no-store")
  template() { return new BylawService().template(); }

  @Post()
  @Header("Cache-Control", "no-store")
  publish(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Body() b: unknown) {
    const prod = this.resolveProduct(r);
    return this.auth(r, t, w, PERM_WRITE[prod], (tx, tenant, actor) => this.svc.publish(tx, tenant, prod, w, actor, b));
  }

  @Delete()
  @Header("Cache-Control", "no-store")
  deleteDocument(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string) {
    const prod = this.resolveProduct(r);
    return this.auth(r, t, w, PERM_WRITE[prod], (tx, tenant, actor) => this.svc.deleteDocument(tx, tenant, prod, w, actor));
  }

  @Post("import")
  @Header("Cache-Control", "no-store")
  importRules(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Body() b: unknown) {
    const prod = this.resolveProduct(r);
    return this.auth(r, t, w, PERM_WRITE[prod], (tx, tenant, actor) => this.svc.importRules(tx, tenant, prod, w, actor, b));
  }

  @Post("articles")
  @Header("Cache-Control", "no-store")
  addArticle(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Body() b: unknown) {
    const prod = this.resolveProduct(r);
    return this.auth(r, t, w, PERM_WRITE[prod], (tx, tenant, actor) => this.svc.addArticle(tx, tenant, prod, w, actor, b));
  }

  @Patch("articles/:articleId")
  @Header("Cache-Control", "no-store")
  editArticle(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Param("articleId") a: string, @Body() b: unknown) {
    const prod = this.resolveProduct(r);
    return this.auth(r, t, w, PERM_WRITE[prod], (tx, tenant, actor) => this.svc.editArticle(tx, tenant, prod, w, a, actor, b));
  }

  @Delete("articles/:articleId")
  @Header("Cache-Control", "no-store")
  removeArticle(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Param("articleId") a: string) {
    const prod = this.resolveProduct(r);
    return this.auth(r, t, w, PERM_WRITE[prod], (tx, tenant, actor) => this.svc.removeArticle(tx, tenant, prod, w, a, actor));
  }

  @Patch("preamble")
  @Header("Cache-Control", "no-store")
  updatePreamble(@Req() r: Request, @Param("tenantId") t: string, @Param("workspaceId") w: string, @Body() b: unknown) {
    const prod = this.resolveProduct(r);
    return this.auth(r, t, w, PERM_WRITE[prod], (tx, tenant, actor) => this.svc.updatePreamble(tx, tenant, prod, w, actor, b));
  }
}
