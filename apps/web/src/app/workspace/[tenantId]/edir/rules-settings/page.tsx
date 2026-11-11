import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { destinationSwitchLabel, hasContextChoice, readMemberPortalDashboard, readTenantContext, productPath, readWorkspaceResolution } from "../../../../../lib/workspace";
import { getApiOrigin } from "../../../../../lib/api-origin";
import { EdirRulesSettings } from "../../../../../features/edir/rules-settings";

type Setting = { settingId: string; workspaceId: string; workspaceName?: string; sequenceNo: string; name: string; description: string | null; value: string; revision?: number; createdAt?: string; updatedAt?: string };
export default async function EdirRulesSettingsPage({ params, searchParams }: { params: Promise<{ tenantId: string }>; searchParams: Promise<{ edir?: string }> }) {
  const { tenantId } = await params;
  const query = await searchParams;
  const workspaceId = typeof query.edir === "string" ? query.edir : undefined;
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, "EDIR", workspaceId);
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable") return <ServiceUnavailable />;
  if (context.value.audience !== "MEMBER" && !workspaceId && context.value.workspaceId) redirect(`${productPath(context.value.tenantId, "EDIR")}/rules-settings?edir=${encodeURIComponent(context.value.workspaceId)}`);
  const resolution = await readWorkspaceResolution(cookie);
  if (resolution.kind === "unauthenticated") redirect("/login");
  if (resolution.kind === "denied") return <AccessDenied />;
  if (resolution.kind === "unavailable") return <ServiceUnavailable />;
  const memberDashboard = context.value.audience === "MEMBER"
    ? await readMemberPortalDashboard(cookie, context.value.tenantId, "EDIR")
    : null;
  let settings: Setting[] = [];
  let loadError = false;
  if (context.value.audience === "MEMBER") {
    const response = await fetch(`${getApiOrigin()}/api/member-portal/${encodeURIComponent(context.value.tenantId)}/EDIR/rules-settings`, { headers: { cookie }, cache: "no-store" }).catch(() => null);
    if (!response?.ok) loadError = true;
    else settings = await response.json() as Setting[];
  } else if (context.value.workspaceId) {
    const response = await fetch(`${getApiOrigin()}/api/edir/tenants/${encodeURIComponent(context.value.tenantId)}/workspaces/${encodeURIComponent(context.value.workspaceId)}/custom-settings`, { headers: { cookie }, cache: "no-store" }).catch(() => null);
    if (!response?.ok) loadError = true;
    else settings = await response.json() as Setting[];
  }
  return <ContextLanding title="EDIR" tenantName={context.value.audience === "MEMBER" && memberDashboard?.kind === "ok" ? memberDashboard.value.memberName || memberDashboard.value.personName : context.value.workspaceName ?? context.value.tenantName} tenantId={context.value.tenantId} workspaceId={context.value.workspaceId ?? undefined} audience={context.value.audience} tenantRole={context.value.role} canSwitch={hasContextChoice(resolution.value)} switchLabel={destinationSwitchLabel(resolution.value)}>
    <EdirRulesSettings tenantId={context.value.tenantId} workspaceId={context.value.workspaceId ?? undefined} memberView={context.value.audience === "MEMBER"} initialSettings={settings} loadError={loadError} />
  </ContextLanding>;
}
