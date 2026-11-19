import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { SubscriptionOverview, type TenantSubscriptionOverview } from "../../../../../features/workspace/subscription-overview";
import { getApiOrigin } from "../../../../../lib/api-origin";
import { productPath } from "../../../../../lib/workspace";

export default async function SubscriptionPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string; product: string }>;
  searchParams: Promise<{ edir?: string; equb?: string }>;
}) {
  const { tenantId, product } = await params;
  if (product !== "edir" && product !== "equb") notFound();
  const productCode = product === "edir" ? "EDIR" : "EQUB";
  const query = await searchParams;
  const workspaceId = productCode === "EDIR" ? query.edir : query.equb;
  const cookie = (await headers()).get("cookie") ?? "";
  const url = new URL(`/api/platform/tenants/${encodeURIComponent(tenantId)}/subscription`, getApiOrigin());
  url.searchParams.set("product", productCode);
  if (workspaceId) url.searchParams.set("workspaceId", workspaceId);
  let response: Response;
  try {
    response = await fetch(url, { headers: { cookie }, cache: "no-store" });
  } catch {
    return <ServiceUnavailable message="Subscription details are currently unavailable." />;
  }
  if (response.status === 401) redirect("/login");
  if (response.status === 403) {
    let message: string | undefined;
    try {
      const body = await response.json() as { message?: unknown };
      if (typeof body.message === "string") message = body.message;
    } catch {
      // Keep the standard access message if the API has no JSON error body.
    }
    return <AccessDenied message={message} />;
  }
  if (!response.ok) return <ServiceUnavailable message="Subscription details are currently unavailable." />;
  const initial = await response.json() as TenantSubscriptionOverview & { tenantName: string; role: string };
  const selectedWorkspaceId = workspaceId ?? (initial.subscriptions.length === 1 ? initial.subscriptions[0]?.workspaceId : undefined);
  if (!workspaceId && selectedWorkspaceId) {
    const key = productCode === "EDIR" ? "edir" : "equb";
    redirect(`${productPath(tenantId, productCode)}/subscription?${key}=${encodeURIComponent(selectedWorkspaceId)}`);
  }

  return <ContextLanding
    title={productCode}
    tenantName={initial.subscriptions.find((item) => item.workspaceId === selectedWorkspaceId)?.workspaceName ?? initial.tenantName}
    tenantId={tenantId}
    workspaceId={selectedWorkspaceId}
    audience="ADMIN"
    tenantRole={initial.role}
    pageTitle="Subscription"
  >
    <SubscriptionOverview initial={initial} />
  </ContextLanding>;
}
