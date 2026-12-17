import { Body, Controller, Get, Header, Param, Post, Req } from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { requirePlatformAdmin } from "../platform-admin.js";
import { SupportAccessService } from "./support-access.service.js";

type Request = { headers: IncomingHttpHeaders };

const service = new SupportAccessService();

/** Platform administrators ask for, withdraw and end support access. */
@Controller("api/platform/support-access")
export class PlatformSupportAccessController {
  @Get()
  @Header("Cache-Control", "no-store")
  async list(@Req() request: Request) {
    await requirePlatformAdmin(request.headers);
    return service.platformList();
  }

  @Post()
  async request(@Req() request: Request, @Body() body: unknown) {
    const operator = await requirePlatformAdmin(request.headers);
    return service.request(operator, body);
  }

  @Post(":tenantId/:caseId/cancel")
  async cancel(@Req() request: Request, @Param("tenantId") tenantId: string, @Param("caseId") caseId: string) {
    const operator = await requirePlatformAdmin(request.headers);
    return service.cancel(operator, tenantId, caseId);
  }

  @Post(":tenantId/:caseId/end")
  async end(@Req() request: Request, @Param("tenantId") tenantId: string, @Param("caseId") caseId: string) {
    const operator = await requirePlatformAdmin(request.headers);
    return service.platformEnd(operator, tenantId, caseId);
  }
}

/** An EDIR's or EQUB's officers answer support requests and can end access early. */
@Controller("api/support-access/tenants/:tenantId/:product/workspaces/:workspaceId")
export class WorkspaceSupportAccessController {
  @Get()
  @Header("Cache-Control", "no-store")
  list(@Req() request: Request, @Param("tenantId") tenantId: string, @Param("product") product: string, @Param("workspaceId") workspaceId: string) {
    return service.workspaceList(fromNodeHeaders(request.headers), tenantId, product.toUpperCase(), workspaceId);
  }

  @Post(":caseId/approve")
  approve(@Req() request: Request, @Param("tenantId") tenantId: string, @Param("product") product: string, @Param("workspaceId") workspaceId: string, @Param("caseId") caseId: string) {
    return service.approve(fromNodeHeaders(request.headers), tenantId, product.toUpperCase(), workspaceId, caseId);
  }

  @Post(":caseId/reject")
  reject(@Req() request: Request, @Param("tenantId") tenantId: string, @Param("product") product: string, @Param("workspaceId") workspaceId: string, @Param("caseId") caseId: string, @Body() body: unknown) {
    return service.reject(fromNodeHeaders(request.headers), tenantId, product.toUpperCase(), workspaceId, caseId, body);
  }

  @Post(":caseId/end")
  end(@Req() request: Request, @Param("tenantId") tenantId: string, @Param("product") product: string, @Param("workspaceId") workspaceId: string, @Param("caseId") caseId: string) {
    return service.officerEnd(fromNodeHeaders(request.headers), tenantId, product.toUpperCase(), workspaceId, caseId);
  }
}
