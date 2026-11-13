import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { EdirBenefitsPage, type BenefitPageData } from "../../../../../features/edir/benefits-page";
import { destinationSwitchLabel, hasContextChoice, productPath, readTenantContext, readWorkspaceResolution } from "../../../../../lib/workspace";
import { getApiOrigin } from "../../../../../lib/api-origin";

type Params = { params: Promise<{ tenantId: string }>; searchParams: Promise<{ edir?: string; showOpenCases?: string; focusEvent?: string }> };
export default async function BenefitsRoute({ params, searchParams }: Params) {
  const { tenantId } = await params;
  const query = await searchParams;
  const requested = query.edir;
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, "EDIR", requested);
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable") return <ServiceUnavailable />;
  const memberView = context.value.audience === "MEMBER";
  if (!memberView && !requested && context.value.workspaceId) redirect(`${productPath(context.value.tenantId, "EDIR")}/benefits?edir=${encodeURIComponent(context.value.workspaceId)}`);
  const resolution = await readWorkspaceResolution(cookie);
  if (resolution.kind === "unauthenticated") redirect("/login");
  if (resolution.kind === "denied") return <AccessDenied />;
  if (resolution.kind === "unavailable") return <ServiceUnavailable />;
  const empty: BenefitPageData = { memberships: [], events: [], cases: [] };
  const api = getApiOrigin();
  try {
    let initial = empty;
    if (memberView) {
      const response = await fetch(`${api}/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/benefits`, { headers: { cookie }, cache: "no-store" });
      if (!response.ok) throw new Error();
      initial = await response.json() as BenefitPageData;
    } else if (context.value.workspaceId) {
      const prefix = `${api}/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(context.value.workspaceId)}`;
      const benefitsResponse = await fetch(`${prefix}/benefits`, { headers: { cookie }, cache: "no-store" });
      if (!benefitsResponse.ok) throw new Error();
      initial = await benefitsResponse.json() as BenefitPageData;
    }
    return <ContextLanding title="EDIR" tenantName={memberView ? undefined : context.value.workspaceName ?? context.value.tenantName} tenantId={tenantId} workspaceId={context.value.workspaceId ?? undefined} audience={context.value.audience} tenantRole={context.value.role} canSwitch={hasContextChoice(resolution.value)} switchLabel={destinationSwitchLabel(resolution.value)} pageTitle={memberView ? "My events & support" : ""}><EdirBenefitsPage tenantId={tenantId} workspaceId={context.value.workspaceId ?? undefined} memberView={memberView} initial={initial} showOpenCases={query.showOpenCases === "true"} focusEventId={query.focusEvent} /></ContextLanding>;
  } catch {
    return <ServiceUnavailable message="Events and support information is currently unavailable. Please try again shortly." />;
  }
}
