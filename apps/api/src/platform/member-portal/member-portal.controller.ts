import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Header, Param, Post, Put, Query, Req, UnauthorizedException } from "@nestjs/common";
import { auth, Permissions, TenantContext } from "@biquedir/auth";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { MemberPortalService } from "./member-portal.service.js";

@Controller("api/member-portal")
export class MemberPortalController {
  private readonly service = new MemberPortalService();

  @Get(":tenantId/EDIR/benefits")
  @Header("Cache-Control", "no-store")
  async edirBenefits(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try { return await this.service.readEdirBenefits(session.user.id, tenantId); }
    catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Post(":tenantId/EDIR/death-events")
  @Header("Cache-Control", "no-store")
  async submitEdirDeathEvent(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Body() body: unknown) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try { return await this.service.submitEdirDeathEvent(session.user.id, tenantId, body); }
    catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Delete(":tenantId/EDIR/death-events/:eventId")
  @Header("Cache-Control", "no-store")
  async removeOrCancelEdirDeathReport(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Param("eventId") eventId: string, @Body() body: unknown) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try { return await this.service.removeOrCancelEdirDeathReport(session.user.id, tenantId, eventId, body); }
    catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Get(":tenantId/EDIR/activities/:assignmentId/assignable-members")
  @Header("Cache-Control", "no-store")
  async assignableActivityMembers(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Param("assignmentId") assignmentId: string, @Query("q") query = "", @Query("page") page = "1") {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try { return await this.service.readEdirActivityAssignableMembers(session.user.id, tenantId, assignmentId, query, Number(page)); }
    catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Post(":tenantId/EDIR/activities/:assignmentId/members")
  @Header("Cache-Control", "no-store")
  async assignActivityMembers(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Param("assignmentId") assignmentId: string, @Body() body: unknown) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try { return await this.service.assignEdirActivityMembers(session.user.id, tenantId, assignmentId, body); }
    catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Get(":tenantId/EDIR/contributions")
  @Header("Cache-Control", "no-store")
  async edirContributions(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      return await this.service.readEdirContributions(session.user.id, tenantId);
    } catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Post(":tenantId/EDIR/payment-requests")
  @Header("Cache-Control", "no-store")
  async submitEdirPaymentRequest(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Body() body: unknown) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      return await this.service.submitEdirPaymentRequest(session.user.id, tenantId, body);
    } catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Get(":tenantId/EDIR/rules-settings")
  @Header("Cache-Control", "no-store")
  async edirRulesSettings(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      return await this.service.readEdirRulesSettings(session.user.id, tenantId);
    } catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Get(":tenantId/EDIR/rules-settings/:settingId/versions")
  @Header("Cache-Control", "no-store")
  async edirRuleSettingVersions(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Param("settingId") settingId: string) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      return await this.service.readEdirRuleSettingVersions(session.user.id, tenantId, settingId);
    } catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }
  @Get(":tenantId/EDIR/family")
  @Header("Cache-Control", "no-store")
  async edirFamily(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      return await this.service.readEdirFamily(session.user.id, tenantId);
    } catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Get(":tenantId/EDIR/governance")
  @Header("Cache-Control", "no-store")
  async edirGovernance(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      return await this.service.readEdirGovernance(session.user.id, tenantId);
    } catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Post(":tenantId/EDIR/family")
  @Header("Cache-Control", "no-store")
  async submitEdirFamilyRequest(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Body() body: unknown) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      return await this.service.submitEdirFamilyRequest(session.user.id, tenantId, body);
    } catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Get(":tenantId/EQUB/savings")
  @Header("Cache-Control", "no-store")
  async equbSavings(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      return await this.service.readEqubSavings(session.user.id, tenantId);
    } catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Post(":tenantId/EQUB/payment-requests")
  @Header("Cache-Control", "no-store")
  async submitEqubPaymentRequest(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Body() body: unknown) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      return await this.service.submitEqubPaymentRequest(session.user.id, tenantId, body);
    } catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Put(":tenantId/EQUB/payment-requests/:requestId/withdraw")
  @Header("Cache-Control", "no-store")
  async withdrawEqubPaymentRequest(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Param("requestId") requestId: string) {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      return await this.service.withdrawEqubPaymentRequest(session.user.id, tenantId, requestId);
    } catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }

  @Get(":tenantId/:product")
  @Header("Cache-Control", "no-store")
  async dashboard(@Req() request: { headers: IncomingHttpHeaders }, @Param("tenantId") tenantId: string, @Param("product") product: string) {
    if (product !== "EDIR" && product !== "EQUB") throw new BadRequestException();
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();
    try {
      return await this.service.read(session.user.id, tenantId, product);
    } catch (error) {
      if (error instanceof TenantContext.TenantContextResolutionError || error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
      throw error;
    }
  }
}
