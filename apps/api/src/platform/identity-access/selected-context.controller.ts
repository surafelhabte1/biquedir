import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Param,
  Query,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import {
  auth,
  authorizeSelectedPlatformContext,
  authorizeSelectedTenantContext,
  Permissions,
  TenantContext,
} from "@biquedir/auth";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";

@Controller("api/platform/context")
export class SelectedContextController {
  private async identity(request: { headers: IncomingHttpHeaders }) {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });
    if (!session?.user?.id) throw new UnauthorizedException();
    return session.user.id;
  }

  private denied(error: unknown): never {
    if (
      error instanceof Permissions.AuthorizationDeniedError ||
      error instanceof TenantContext.TenantContextResolutionError
    ) {
      throw new ForbiddenException();
    }
    throw error;
  }

  @Get("tenant/:tenantId/:product")
  @Header("Cache-Control", "no-store")
  async tenant(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("tenantId") tenantId: string,
    @Param("product") product: string,
    @Query("workspaceId") workspaceId?: string,
  ) {
    const authUserId = await this.identity(request);
    if (product !== "EDIR" && product !== "EQUB")
      throw new BadRequestException();
    const now = new Date();
    try {
      return await authorizeSelectedTenantContext(
        authUserId,
        tenantId,
        product,
        workspaceId,
        now,
      );
    } catch (error) {
      this.denied(error);
    }
  }

  @Get("platform")
  @Header("Cache-Control", "no-store")
  async platform(@Req() request: { headers: IncomingHttpHeaders }) {
    const authUserId = await this.identity(request);
    const now = new Date();
    try {
      return await authorizeSelectedPlatformContext(authUserId, now);
    } catch (error) {
      this.denied(error);
    }
  }
}
