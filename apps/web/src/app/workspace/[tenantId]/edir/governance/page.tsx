import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { EdirGovernancePage, type GovernanceData } from "../../../../../features/edir/governance-page";
import { destinationSwitchLabel, hasContextChoice, productPath, readTenantContext, readWorkspaceResolution } from "../../../../../lib/workspace";
import { getApiOrigin } from "../../../../../lib/api-origin";

export default async function GovernanceRoute({ params, searchParams }: { params: Promise<{ tenantId: string }>; searchParams: Promise<{ edir?: string; focusMeeting?: string }> }) {
  const { tenantId } = await params;
  const query = await searchParams;
  const requested = typeof query.edir === "string" ? query.edir : undefined;
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, "EDIR", requested);
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable") return <ServiceUnavailable />;
  const memberView = context.value.audience === "MEMBER";
  if (!memberView && !requested && context.value.workspaceId) redirect(`${productPath(context.value.tenantId, "EDIR")}/governance?edir=${encodeURIComponent(context.value.workspaceId)}`);
  const resolution = await readWorkspaceResolution(cookie);
  if (resolution.kind === "unauthenticated") redirect("/login");
  if (resolution.kind === "denied") return <AccessDenied />;
  if (resolution.kind === "unavailable") return <ServiceUnavailable />;
  let data: GovernanceData = { members: [], meetings: [], decisions: [], committees: [], officeHolders: [] };
  let actions = { manageMeetings: false, manageGovernance: false };
  let loadError = false;
  if (memberView) {
    const response = await fetch(`${getApiOrigin()}/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/governance`, { headers: { cookie }, cache: "no-store" }).catch(() => null);
    if (!response?.ok) loadError = true;
    else data = await response.json() as GovernanceData;
  } else if (context.value.workspaceId) {
    const prefix = `${getApiOrigin()}/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(context.value.workspaceId)}`;
    const [meetingsResponse, governanceResponse, actionsResponse] = await Promise.all([
      fetch(`${prefix}/meetings`, { headers: { cookie }, cache: "no-store" }).catch(() => null),
      fetch(`${prefix}/governance`, { headers: { cookie }, cache: "no-store" }).catch(() => null),
      fetch(`${getApiOrigin()}/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/available-actions?workspaceId=${encodeURIComponent(context.value.workspaceId)}`, { headers: { cookie }, cache: "no-store" }).catch(() => null),
    ]);
    if (!meetingsResponse?.ok || !governanceResponse?.ok || !actionsResponse?.ok) loadError = true;
    else {
      const meetings = await meetingsResponse.json() as Pick<GovernanceData, "members" | "meetings" | "amountSettings">;
      const governance = await governanceResponse.json() as Pick<GovernanceData, "decisions" | "committees" | "officeHolders">;
      data = { ...meetings, ...governance };
      const permissions = await actionsResponse.json() as typeof actions;
      actions = { manageMeetings: !!permissions.manageMeetings, manageGovernance: !!permissions.manageGovernance };
    }
  } else loadError = true;
  return <ContextLanding title="EDIR" tenantName={memberView ? undefined : context.value.workspaceName ?? context.value.tenantName} tenantId={tenantId} workspaceId={context.value.workspaceId ?? undefined} audience={context.value.audience} tenantRole={context.value.role} canSwitch={hasContextChoice(resolution.value)} switchLabel={destinationSwitchLabel(resolution.value)} pageTitle={memberView ? "My meetings & decisions" : "Meetings & decisions"}>
    <EdirGovernancePage tenantId={tenantId} workspaceId={context.value.workspaceId ?? undefined} memberView={memberView} actions={actions} initial={data} loadError={loadError} focusMeetingId={query.focusMeeting} />
  </ContextLanding>;
}
