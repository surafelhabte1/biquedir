import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { hasContextChoice, destinationSwitchLabel, readTenantContext, readWorkspaceResolution, workspaceSwitchTarget, readEqubCycleName } from "../../lib/workspace";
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
  const result = await readTenantContext(cookie, tenantId, "EQUB");
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "denied") return <AccessDenied />;
  if (result.kind === "unavailable") return <ServiceUnavailable message="The backend API is unreachable. Please ensure the API is running on port 3002 (pnpm dev:api)." />;
  const discovery = await readWorkspaceResolution(cookie);
  if (discovery.kind === "unauthenticated") redirect("/login");
  if (discovery.kind === "denied") return <AccessDenied />;
  if (discovery.kind === "unavailable") return <ServiceUnavailable message="The backend API is unreachable. Please ensure the API is running on port 3002 (pnpm dev:api)." />;
  const cycleName = typeof equb === "string" && typeof cycle === "string"
    ? await readEqubCycleName(cookie, result.value.tenantId, equb, cycle)
    : null;
  return <ContextLanding title="EQUB" tenantName={result.value.tenantName} tenantId={result.value.tenantId}
    workspaceId={typeof equb === "string" ? equb : undefined} cycleId={typeof cycle === "string" ? cycle : undefined}
    cycleName={cycleName ?? undefined}
    cycleStatus={cycleStatus === "finished" ? "finished" : "active"}
    equbView={view} canSwitch={discovery.kind === "ok" && hasContextChoice(discovery.value)}
      switchLabel={discovery.kind === "ok" ? destinationSwitchLabel(discovery.value) : undefined}
      switchTo={discovery.kind === "ok" ? workspaceSwitchTarget(discovery.value, "EQUB") : undefined} />;
}
