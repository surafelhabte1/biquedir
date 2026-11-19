import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { auth, authorizeSelectedPlatformContext, Permissions } from "@biquedir/auth";
import { withAuthUserTransaction } from "@biquedir/database";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";

export async function requirePlatformAdmin(requestHeaders: IncomingHttpHeaders) {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(requestHeaders) });
  const authUserId = session?.user?.id;
  if (!authUserId) throw new UnauthorizedException();
  try {
    await authorizeSelectedPlatformContext(authUserId);
  } catch (error) {
    if (error instanceof Permissions.AuthorizationDeniedError) throw new ForbiddenException();
    throw error;
  }
  const account = await withAuthUserTransaction(authUserId, (tx) =>
    tx.platformUserAccount.findUnique({ where: { authUserId }, select: { userId: true, accountStatus: true } }));
  if (!account || account.accountStatus !== "ACTIVE") throw new ForbiddenException();
  return account.userId;
}
