import { Body, Controller, Get, Header, Param, Patch, Post, Query, Req } from "@nestjs/common";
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

  @Get("subscription/available-plans")
  @Header("Cache-Control", "no-store")
  availablePlans(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("tenantId") tenantId: string,
    @Query("product") product?: string,
    @Query("workspaceId") workspaceId?: string,
    @Query("cycleId") cycleId?: string,
  ) {
    return this.service.availableSubscriptionPlans(fromNodeHeaders(request.headers), tenantId, product, workspaceId, cycleId);
  }

  @Post("subscription/requests")
  @Header("Cache-Control", "no-store")
  requestPlan(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("tenantId") tenantId: string,
    @Body() body: unknown,
  ) {
    return this.service.requestSubscriptionPlan(fromNodeHeaders(request.headers), tenantId, body);
  }

  @Post("subscription/requests/:requestId/cancel")
  @Header("Cache-Control", "no-store")
  cancelPlanRequest(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("tenantId") tenantId: string,
    @Param("requestId") requestId: string,
  ) {
    return this.service.cancelSubscriptionPlanRequest(
      fromNodeHeaders(request.headers),
      tenantId,
      requestId,
    );
  }
}
