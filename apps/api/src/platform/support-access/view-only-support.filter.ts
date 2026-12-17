import { Catch, ForbiddenException, type ArgumentsHost, type ExceptionFilter } from "@nestjs/common";
import { auth } from "@biquedir/auth";
import { withAuthUserTransaction, withTenantTransaction } from "@biquedir/database";
import { SharedValidation } from "@biquedir/validation";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";

type Request = { method: string; params?: Record<string, string | undefined>; headers: IncomingHttpHeaders };
type Response = { status(code: number): { json(body: unknown): unknown } };

export const VIEW_ONLY_SUPPORT_MESSAGE =
  "Your support access is view only, so you cannot make changes. Request view and edit access, or ask one of the organization's officers to do it.";

/**
 * Many endpoints answer a missing permission with a bare "Forbidden". When the
 * caller is platform support with view-only access to that organization, say
 * so instead, so the administrator knows why the change was refused.
 */
@Catch(ForbiddenException)
export class ViewOnlySupportForbiddenFilter implements ExceptionFilter {
  async catch(exception: ForbiddenException, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    let body = exception.getResponse();
    if (await this.isViewOnlySupportWrite(request, exception).catch(() => false))
      body = { statusCode: 403, error: "Forbidden", message: VIEW_ONLY_SUPPORT_MESSAGE };
    response.status(403).json(body);
  }

  private async isViewOnlySupportWrite(request: Request, exception: ForbiddenException) {
    if (exception.message !== "Forbidden") return false;
    if (request.method === "GET" || request.method === "HEAD") return false;
    const tenantId = request.params?.tenantId;
    if (!tenantId || !SharedValidation.UuidSchema.safeParse(tenantId).success) return false;
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    const authUserId = session?.user?.id;
    if (!authUserId) return false;
    const account = await withAuthUserTransaction(authUserId, (tx) =>
      tx.platformUserAccount.findUnique({ where: { authUserId }, select: { userId: true } }));
    if (!account) return false;
    const now = new Date();
    const codes = await withTenantTransaction(tenantId, (tx) =>
      tx.platformRoleAssignment.findMany({
        where: {
          userId: account.userId,
          tenantId,
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
          roleRef: { status: "ACTIVE", tenantId },
        },
        select: { roleRef: { select: { roleCode: true } } },
      }));
    const roleCodes = codes.map((row) => row.roleRef.roleCode);
    return roleCodes.some((code) => /_SUPPORT_VIEW$/.test(code)) && !roleCodes.some((code) => /_SUPPORT_EDIT$/.test(code));
  }
}
