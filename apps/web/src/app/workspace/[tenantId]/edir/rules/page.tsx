import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { destinationSwitchLabel, hasContextChoice, readMemberPortalDashboard, readTenantContext, productPath, readWorkspaceResolution } from "../../../../../lib/workspace";
import { BylawPage } from "../../../../../features/bylaws/bylaw-page";

export default async function EdirRulesPage({ params, searchParams }: { params: Promise<{ tenantId: string }>; searchParams: Promise<{ edir?: string }> }) {
  const { tenantId } = await params;
  const query = await searchParams;
  const workspaceId = typeof query.edir === "string" ? query.edir : undefined;
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, "EDIR", workspaceId);
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable") return <ServiceUnavailable />;
  if (!workspaceId && context.value.workspaceId)
    redirect(`${productPath(context.value.tenantId, "EDIR")}/rules?edir=${encodeURIComponent(context.value.workspaceId)}`);
  const resolution = await readWorkspaceResolution(cookie);
  if (resolution.kind === "unauthenticated") redirect("/login");
  if (resolution.kind === "denied") return <AccessDenied />;
  if (resolution.kind === "unavailable") return <ServiceUnavailable />;
  const memberDashboard = context.value.audience === "MEMBER"
    ? await readMemberPortalDashboard(cookie, context.value.tenantId, "EDIR")
    : null;
  return (
    <ContextLanding
      title="EDIR"
      tenantName={context.value.audience === "MEMBER" && memberDashboard?.kind === "ok" ? memberDashboard.value.memberName || memberDashboard.value.personName : context.value.workspaceName ?? context.value.tenantName}
      tenantId={context.value.tenantId}
      workspaceId={context.value.workspaceId ?? undefined}
      audience={context.value.audience}
      tenantRole={context.value.role}
      canSwitch={hasContextChoice(resolution.value)}
      switchLabel={destinationSwitchLabel(resolution.value)}
    >
      {context.value.workspaceId ? (
        <BylawPage tenantId={context.value.tenantId} product="edir" workspaceId={context.value.workspaceId} readOnly={context.value.audience === "MEMBER"} />
      ) : (
        <AccessDenied />
      )}
    </ContextLanding>
  );
}
