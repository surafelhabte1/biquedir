import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Req,
  UnauthorizedException,
} from "@nestjs/common";
import { auth, resolveWorkspaceContexts } from "@biquedir/auth";
import { withTenantTransaction } from "@biquedir/database";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import type {
  WorkspaceAnalytics,
  WorkspaceTenantAnalytics,
} from "@biquedir/contracts/platform";

@Controller("api/platform")
export class WorkspaceAnalyticsController {
  @Get("workspace-analytics/:product")
  @Header("Cache-Control", "no-store")
  async analytics(
    @Req() request: { headers: IncomingHttpHeaders },
    @Param("product") productParam: string,
  ): Promise<WorkspaceAnalytics> {
    const product = productParam.toUpperCase();
    if (product !== "EDIR" && product !== "EQUB") throw new NotFoundException();
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session?.user?.id) throw new UnauthorizedException();

    const resolution = await resolveWorkspaceContexts(session.user.id);
    const tenants = resolution.tenants.filter(
      tenant => tenant.isAdmin && tenant.products.includes(product),
    );

    const results: WorkspaceTenantAnalytics[] = [];
    for (const tenant of tenants) {
      const stats = await withTenantTransaction(tenant.tenantId, async tx => {
        if (product === "EQUB") {
          const [members] = await tx.$queryRaw<Array<{ c: number }>>`
            SELECT count(DISTINCT person_id)::int AS c
            FROM equb.cycle_participation
            WHERE tenant_id = ${tenant.tenantId}::uuid AND current_status = 'ACTIVE'`;
          const [contributions] = await tx.$queryRaw<Array<{ total: string }>>`
            WITH obligations AS (
              SELECT s.equb_obligation_id, s.amount,
                COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS collected
              FROM equb.contribution_schedule_item s
              JOIN finance.obligation_identity i ON i.obligation_identity_id = s.obligation_identity_id AND i.tenant_id = s.tenant_id
              LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = i.obligation_identity_id AND a.tenant_id = s.tenant_id
              LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = s.tenant_id
              WHERE s.tenant_id = ${tenant.tenantId}::uuid AND s.status NOT IN ('CANCELLED','VOID')
              GROUP BY s.equb_obligation_id, s.amount
            )
            SELECT COALESCE(sum(LEAST(collected, amount)), 0)::text AS total FROM obligations`;
          const [cycles] = await tx.$queryRaw<Array<{ c: number }>>`
            SELECT count(*)::int AS c FROM equb.cycle
            WHERE tenant_id = ${tenant.tenantId}::uuid
              AND lifecycle_status NOT IN ('COMPLETED','CLOSED','FINISHED','CANCELLED','ARCHIVED')`;
          return {
            memberCount: members?.c ?? 0,
            totalContributions: contributions?.total ?? "0",
            activeCycles: cycles?.c ?? 0,
          };
        }
        const [members] = await tx.$queryRaw<Array<{ c: number }>>`
          SELECT count(*)::int AS c FROM edir.membership
          WHERE tenant_id = ${tenant.tenantId}::uuid AND current_status = 'ACTIVE'`;
        const [contributions] = await tx.$queryRaw<Array<{ total: string }>>`
          WITH obligations AS (
            SELECT o.edir_obligation_id, o.amount,
              COALESCE(sum(a.allocated_amount) FILTER (WHERE p.status NOT IN ('VOID','REVERSED','CANCELLED','FAILED')), 0) AS collected
            FROM edir.contribution_obligation o
            JOIN finance.obligation_identity i ON i.obligation_identity_id = o.obligation_identity_id AND i.tenant_id = o.tenant_id
            LEFT JOIN finance.payment_allocation a ON a.obligation_identity_id = i.obligation_identity_id AND a.tenant_id = o.tenant_id
            LEFT JOIN finance.payment p ON p.payment_id = a.payment_id AND p.tenant_id = o.tenant_id
            WHERE o.tenant_id = ${tenant.tenantId}::uuid AND o.status NOT IN ('CANCELLED','VOID')
            GROUP BY o.edir_obligation_id, o.amount
          )
          SELECT COALESCE(sum(LEAST(collected, amount)), 0)::text AS total FROM obligations`;
        return {
          memberCount: members?.c ?? 0,
          totalContributions: contributions?.total ?? "0",
        };
      });
      results.push({ tenantId: tenant.tenantId, name: tenant.name, currency: "ETB", ...stats });
    }
    return { product, tenants: results };
  }
}
