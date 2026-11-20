import { Body, Controller, Get, Header, Param, Patch, Query, Req } from "@nestjs/common";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { TenantSettingsService } from "./tenant-settings.service.js";

@Controller("api/platform/tenants/:tenantId")
export class TenantSettingsController {
  private readonly service = new TenantSettingsService();

  @Get("settings")
  @Header("Cache-Control", "no-store")
  read(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string) {
    return this.service.read(fromNodeHeaders(request.headers), tenantId);
  }

  @Patch("settings")
  @Header("Cache-Control", "no-store")
  update(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Body() body: unknown) {
    return this.service.update(fromNodeHeaders(request.headers), tenantId, body);
  }

  @Get("subscription")
  @Header("Cache-Control", "no-store")
  subscription(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("tenantId") tenantId: string,
    @Query("product") product?: string,
    @Query("workspaceId") workspaceId?: string,
  ) {
    return this.service.readSubscription(fromNodeHeaders(request.headers), tenantId, product, workspaceId);
  }
}
