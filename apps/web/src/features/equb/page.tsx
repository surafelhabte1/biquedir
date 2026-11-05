import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { hasContextChoice, destinationSwitchLabel, productPath, readMemberPortalDashboard, readTenantContext, readWorkspaceResolution, workspaceSwitchTarget, readEqubCycleName } from "../../lib/workspace";
import { MemberDashboard } from "../workspace/member-dashboard";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../workspace/context-view";
import type { EqubView } from "./presentation";

export type EqubRouteProps = {
  params: Promise<{ tenantId: string; product: string }>;
  searchParams: Promise<{ equb?: string; cycle?: string; cycleStatus?: string }>;
};
export async function EqubPage({ params, searchParams, view }: EqubRouteProps & { view: EqubView }) {
  const { tenantId, product } = await params;
  if (product !== "equb") notFound();
  const { equb, cycle, cycleStatus } = await searchParams;
  const cookie = (await headers()).get("cookie") ?? "";
  const requestedWorkspaceId = typeof equb === "string" ? equb : undefined;
  const result = await readTenantContext(cookie, tenantId, "EQUB", requestedWorkspaceId);
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "denied") return <AccessDenied />;
  if (result.kind === "unavailable") return <ServiceUnavailable message="The backend API is unreachable. Please ensure the API is running on port 3002 (pnpm dev:api)." />;
  if (!requestedWorkspaceId && result.value.workspaceId) {
    const route = view === "overview" ? productPath(result.value.tenantId, "EQUB") : `${productPath(result.value.tenantId, "EQUB")}/${view === "contributions" ? "contributions" : view}`;
    redirect(`${route}?equb=${encodeURIComponent(result.value.workspaceId)}${typeof cycle === "string" ? `&cycle=${encodeURIComponent(cycle)}` : ""}`);
  }
  const discovery = await readWorkspaceResolution(cookie);
  if (discovery.kind === "unauthenticated") redirect("/login");
  if (discovery.kind === "denied") return <AccessDenied />;
  if (discovery.kind === "unavailable") return <ServiceUnavailable message="The backend API is unreachable. Please ensure the API is running on port 3002 (pnpm dev:api)." />;
  if (result.value.audience === "MEMBER") {
    if (view !== "overview") redirect(productPath(result.value.tenantId, "EQUB"));
    const dashboard = await readMemberPortalDashboard(cookie, result.value.tenantId, "EQUB");
    if (dashboard.kind === "unauthenticated") redirect("/login");
    if (dashboard.kind === "denied") return <AccessDenied />;
    if (dashboard.kind === "unavailable") return <ServiceUnavailable message="Your member dashboard is currently unavailable. Please try again shortly." />;
    return <ContextLanding title="EQUB" tenantName={result.value.workspaceName ?? result.value.tenantName} tenantId={result.value.tenantId} audience="MEMBER"
      canSwitch={hasContextChoice(discovery.value)} switchLabel={destinationSwitchLabel(discovery.value)} switchTo={workspaceSwitchTarget(discovery.value, "EQUB")}>
      <MemberDashboard dashboard={dashboard.value} />
    </ContextLanding>;
  }
  const cycleName = typeof equb === "string" && typeof cycle === "string"
    ? await readEqubCycleName(cookie, result.value.tenantId, equb, cycle)
    : null;
  return <ContextLanding title="EQUB" tenantName={result.value.workspaceName ?? result.value.tenantName} tenantId={result.value.tenantId}
    workspaceId={result.value.workspaceId ?? requestedWorkspaceId} cycleId={typeof cycle === "string" ? cycle : undefined}
    cycleName={cycleName ?? undefined}
    cycleStatus={cycleStatus === "finished" ? "finished" : "active"}
    equbView={view} canSwitch={discovery.kind === "ok" && hasContextChoice(discovery.value)}
    switchLabel={discovery.kind === "ok" ? destinationSwitchLabel(discovery.value) : undefined}
    switchTo={discovery.kind === "ok" ? workspaceSwitchTarget(discovery.value, "EQUB") : undefined} />;
}
