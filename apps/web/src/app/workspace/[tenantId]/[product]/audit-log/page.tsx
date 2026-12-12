import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { AuditLogTable, type AuditLogEntry } from "../../../../../features/audit/audit-log-table";
import { readTenantContext } from "../../../../../lib/workspace";
import { getApiOrigin } from "../../../../../lib/api-origin";
import { EqubPage, type EqubRouteProps } from "../../../../../features/equb/page";
import { EdirWorkspaceSelector } from "../../../../../features/edir/workspace-selector";

export default async function WorkspaceAuditLogPage(props: EqubRouteProps) {
  const { tenantId, product: productParam } = await props.params;
  const product = productParam.toUpperCase();
  if (product !== "EDIR" && product !== "EQUB") return <AccessDenied />;

  if (product === "EQUB") {
    return <EqubPage {...props} view="audit-log" />;
  }

  const query = await props.searchParams;
  const requested = (query as Record<string, string | undefined>).edir ?? query.equb;
  const cookie = (await headers()).get("cookie") ?? "";
  const [context, workspacesRes] = await Promise.all([
    readTenantContext(cookie, tenantId, "EDIR", requested),
    fetch(`${getApiOrigin()}/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces`, {
      headers: { cookie },
      cache: "no-store",
    }).catch(() => null),
  ]);
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable") return <ServiceUnavailable />;
  if (context.value.audience !== "ADMIN" || !context.value.workspaceId) return <AccessDenied />;

  const workspacesData = workspacesRes?.ok ? await workspacesRes.json() as { workspaces?: Array<{ workspaceId: string; name: string }> } : null;
  const workspaces = workspacesData?.workspaces ?? [];

  const endpoint = `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(context.value.workspaceId)}/audit-events`;
  const response = await fetch(`${getApiOrigin()}${endpoint}`, { headers: { cookie }, cache: "no-store" }).catch(() => null);
  const events = response?.ok ? await response.json() as AuditLogEntry[] : [];

  return (
    <ContextLanding
      title="EDIR"
      tenantName={context.value.workspaceName ?? context.value.tenantName}
      tenantId={tenantId}
      workspaceId={context.value.workspaceId}
      audience={context.value.audience}
      tenantRole={context.value.role}
      membershipRole={context.value.membershipRole}
      pageTitle="Audit log"
    >
      <div className="ui-workflow edir-workflow">
        <EdirWorkspaceSelector
          workspaces={workspaces}
          currentWorkspaceId={context.value.workspaceId}
          tenantId={tenantId}
        />
        <AuditLogTable events={events} error={!response?.ok} exportFileName={`edir-${context.value.workspaceName ?? context.value.tenantName}-audit-log`} exportTitle={`${context.value.workspaceName ?? context.value.tenantName} · EDIR audit log`} />
      </div>
    </ContextLanding>
  );
}

