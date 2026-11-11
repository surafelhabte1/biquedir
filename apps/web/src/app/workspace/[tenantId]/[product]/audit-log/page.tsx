import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { AuditLogTable, type AuditLogEntry } from "../../../../../features/audit/audit-log-table";
import { destinationSwitchLabel, hasContextChoice, readTenantContext, readWorkspaceResolution } from "../../../../../lib/workspace";
import { getApiOrigin } from "../../../../../lib/api-origin";

export default async function WorkspaceAuditLogPage({ params, searchParams }: {
  params: Promise<{ tenantId: string; product: string }>;
  searchParams: Promise<{ edir?: string; equb?: string }>;
}) {
  const { tenantId, product: productParam } = await params;
  const product = productParam.toUpperCase();
  if (product !== "EDIR" && product !== "EQUB") return <AccessDenied />;
  const query = await searchParams;
  const requested = product === "EDIR" ? query.edir : query.equb;
  const cookie = (await headers()).get("cookie") ?? "";
  const [context, resolution] = await Promise.all([
    readTenantContext(cookie, tenantId, product, requested),
    readWorkspaceResolution(cookie),
  ]);
  if (context.kind === "unauthenticated" || resolution.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied" || resolution.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable" || resolution.kind === "unavailable") return <ServiceUnavailable />;
  if (context.value.audience !== "ADMIN" || !context.value.workspaceId) return <AccessDenied />;

  const endpoint = product === "EDIR"
    ? `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(context.value.workspaceId)}/audit-events`
    : `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(context.value.workspaceId)}/audit-events`;
  const response = await fetch(`${getApiOrigin()}${endpoint}`, { headers: { cookie }, cache: "no-store" }).catch(() => null);
  const events = response?.ok ? await response.json() as AuditLogEntry[] : [];

  return <ContextLanding title={product} tenantName={context.value.workspaceName ?? context.value.tenantName} tenantId={tenantId} workspaceId={context.value.workspaceId} audience={context.value.audience} tenantRole={context.value.role} canSwitch={hasContextChoice(resolution.value)} switchLabel={destinationSwitchLabel(resolution.value)} pageTitle="Audit log">
    <AuditLogTable events={events} error={!response?.ok} />
  </ContextLanding>;
}
