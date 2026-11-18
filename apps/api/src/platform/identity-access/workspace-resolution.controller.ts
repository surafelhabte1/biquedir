import {
  Controller,
  Get,
  Header,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { auth, resolveWorkspaceContexts } from "@biquedir/auth";
import { withAuthUserTransaction } from "@biquedir/database";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";

@Controller("api/platform")
export class WorkspaceResolutionController {
  @Get("profile")
  @Header("Cache-Control", "no-store")
  async profile(@Req() request: { headers: IncomingHttpHeaders }) {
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
          authUser: { select: { username: true, displayUsername: true } },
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
    return { name, phone };
  }

  @Get("workspace-resolution")
  @Header("Cache-Control", "no-store")
  async resolve(@Req() request: { headers: IncomingHttpHeaders }) {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });
    if (!session?.user?.id) throw new UnauthorizedException();
    return resolveWorkspaceContexts(session.user.id);
  }
}
