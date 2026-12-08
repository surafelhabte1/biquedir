import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../../features/workspace/context-view";
import { AvailableSubscriptionPlans } from "../../../../../../features/workspace/available-subscription-plans";
import type { TenantSubscriptionOverview } from "../../../../../../features/workspace/subscription-overview";
import { getApiOrigin } from "../../../../../../lib/api-origin";

export default async function AvailablePlansPage({ params, searchParams }: {
  params: Promise<{ tenantId: string; product: string }>;
  searchParams: Promise<{ edir?: string; equb?: string; cycle?: string }>;
}) {
  const { tenantId, product } = await params;
  const query = await searchParams;
  if (product !== "edir" && product !== "equb") notFound();
  const productCode = product === "edir" ? "EDIR" : "EQUB";
  const workspaceId = productCode === "EDIR" ? query.edir : query.equb;
  const cycleId = productCode === "EQUB" ? query.cycle : undefined;
  if (!workspaceId || (productCode === "EQUB" && !cycleId)) notFound();

  const cookie = (await headers()).get("cookie") ?? "";
  const url = new URL(`/api/platform/tenants/${encodeURIComponent(tenantId)}/subscription`, getApiOrigin());
  url.searchParams.set("product", productCode);
  url.searchParams.set("workspaceId", workspaceId);
  let response: Response;
  try { response = await fetch(url, { headers: { cookie }, cache: "no-store" }); }
  catch { return <ServiceUnavailable message="Subscription details are currently unavailable." />; }
  if (response.status === 401) redirect("/login");
  if (response.status === 403) {
    let message: string | undefined;
    try { const body = await response.json() as { message?: unknown }; if (typeof body.message === "string") message = body.message; } catch { /* use default access message */ }
    return <AccessDenied message={message} />;
  }
  if (!response.ok) return <ServiceUnavailable message="Subscription details are currently unavailable." />;
  const initial = await response.json() as TenantSubscriptionOverview & { tenantName: string; role: string };
  const item = initial.subscriptions.find((subscription) => productCode === "EDIR" ? subscription.workspaceId === workspaceId : subscription.cycleId === cycleId);
  if (!item) notFound();
  return <ContextLanding title={productCode} tenantName={item.cycleName ? `${item.workspaceName} · ${item.cycleName}` : item.workspaceName} tenantId={tenantId} workspaceId={workspaceId} audience="ADMIN" tenantRole={initial.role}>
    <AvailableSubscriptionPlans tenantId={tenantId} product={productCode} workspaceId={workspaceId} cycleId={cycleId} />
  </ContextLanding>;
}
