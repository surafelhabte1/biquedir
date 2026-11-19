import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { productPath, readTenantContext, readEqubCyclePeriod } from "../../lib/workspace";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../workspace/context-view";
import { equbCycleDate, type EqubView } from "./presentation";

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
    const route = view === "overview" ? productPath(result.value.tenantId, "EQUB") : `${productPath(result.value.tenantId, "EQUB")}/${view}`;
    redirect(`${route}?equb=${encodeURIComponent(result.value.workspaceId)}${typeof cycle === "string" ? `&cycle=${encodeURIComponent(cycle)}` : ""}`);
  }
  const selectedCycle = typeof equb === "string" && typeof cycle === "string"
    ? await readEqubCyclePeriod(cookie, result.value.tenantId, equb, cycle)
    : null;
  const resolvedView: EqubView = view;
  if (result.value.audience === "MEMBER") {
    // Members use the same cycle-scoped views as officers, limited to what they may read.
    const memberViews: EqubView[] = ["overview", "cycles", "savings", "draw", "rules"];
    if (!memberViews.includes(view)) redirect(productPath(result.value.tenantId, "EQUB"));
  }
  return <ContextLanding title="EQUB" tenantName={result.value.workspaceName ?? result.value.tenantName} tenantId={result.value.tenantId}
    workspaceId={result.value.workspaceId ?? requestedWorkspaceId} cycleId={typeof cycle === "string" ? cycle : undefined}
    cycleLabel={selectedCycle ? equbCycleDate(selectedCycle.createdAt) : undefined}
    cycleStatus={cycleStatus === "finished" ? "finished" : "active"}
    equbView={resolvedView}
    audience={result.value.audience} tenantRole={result.value.role}
    memberUserId={result.value.audience === "MEMBER" ? result.value.userId : undefined}
    />;

}
