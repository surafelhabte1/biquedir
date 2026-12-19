import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  Logger,
  Query,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { auth, resolveWorkspaceContexts, TenantContext } from "@biquedir/auth";
import {
  withAuthUserTransaction,
  withTenantTransaction,
} from "@biquedir/database";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import { memberAvatarUris } from "../files/member-avatar.js";

@Controller("api/platform")
export class WorkspaceResolutionController {
  private readonly logger = new Logger(WorkspaceResolutionController.name);

  @Get("profile")
  @Header("Cache-Control", "no-store")
  async profile(
    @Req() request: { headers: IncomingHttpHeaders },
    @Query("tenantId") tenantId?: string,
  ) {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });
    if (!session?.user?.id) throw new UnauthorizedException();
    const account = await withAuthUserTransaction(session.user.id, (tx) =>
      tx.platformUserAccount.findUnique({
        where: { authUserId: session.user.id },
        select: {
          loginIdentifier: true,
          accountStatus: true,
          givenName: true,
          fatherName: true,
          grandfatherName: true,
          phone: true,
          alternatePhone: true,
          authUser: {
            select: { username: true, displayUsername: true, image: true },
          },
        },
      }));
    if (!account || account.accountStatus !== "ACTIVE")
      throw new UnauthorizedException();
    // The account's own phone is the source of truth; fall back to the sign-in identifier.
    const phone = [account.phone, account.alternatePhone, account.authUser?.displayUsername, account.loginIdentifier, account.authUser?.username]
      .map((value) => value?.trim())
      .find((value): value is string => !!value && /^\+?[\d\s().-]{7,22}$/.test(value)
        && value.replace(/\D/g, "").length >= 7 && value.replace(/\D/g, "").length <= 15)
      ?? null;
    const name = [account.givenName, account.fatherName, account.grandfatherName].filter(Boolean).join(" ") || null;
    let avatarUri = account.authUser?.image ?? null;
    if (avatarUri?.startsWith("/api/")) avatarUri = null;
    if (tenantId) {
      let tenantContext: Awaited<
        ReturnType<typeof TenantContext.resolveAuthenticatedTenantContext>
      >;
      try {
        tenantContext = await TenantContext.resolveAuthenticatedTenantContext(
          session.user.id,
          tenantId,
        );
      } catch (error) {
        if (error instanceof TenantContext.TenantContextResolutionError) {
          throw new ForbiddenException();
        }
        throw error;
      }
      const avatarUris = await withTenantTransaction(
        tenantContext.tenantId,
        (tx) =>
          memberAvatarUris(tx, tenantContext.tenantId, [
            tenantContext.userId,
          ]),
      );
      avatarUri = avatarUris.get(tenantContext.userId) ?? null;
    }
    return { name, phone, avatarUri };
  }

  @Get("workspace-resolution")
  @Header("Cache-Control", "no-store")
  async resolve(@Req() request: { headers: IncomingHttpHeaders }) {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });
    if (!session?.user?.id) {
      if (process.env.NODE_ENV !== "production") {
        this.logger.warn(
          JSON.stringify({
            event: "workspace-resolution-auth-failed",
            cookieHeaderPresent: Boolean(request.headers.cookie),
            authorizationHeaderPresent: Boolean(request.headers.authorization),
          }),
        );
      }
      throw new UnauthorizedException();
    }
    return resolveWorkspaceContexts(session.user.id);
  }
}
