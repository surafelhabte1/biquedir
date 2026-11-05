import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  readWorkspaceResolution,
  readWorkspaceAnalytics,
  tenantsForProduct,
  workspaceSwitchTarget,
} from "../../../lib/workspace";
import { AccessDenied, ServiceUnavailable } from "../../../features/workspace/context-view";
import { WorkspaceLanding } from "../../../features/workspace/workspace-landing";

export default async function WorkspaceLandingPage({ params }: { params: Promise<{ product: string }> }) {
  const { product: raw } = await params;
  const product = raw.toUpperCase();
  if (product !== "EDIR" && product !== "EQUB") notFound();
  const cookie = (await headers()).get("cookie") ?? "";
  const resolution = await readWorkspaceResolution(cookie);
  if (resolution.kind === "unauthenticated") redirect("/login");
  if (resolution.kind === "denied") return <AccessDenied />;
  if (resolution.kind === "unavailable") return <ServiceUnavailable />;

  const tenants = tenantsForProduct(resolution.value, product);
  if (!tenants.length) return <AccessDenied />;

  const analytics = tenants.some(tenant => tenant.isAdmin)
    ? await readWorkspaceAnalytics(cookie, product)
    : undefined;

  return (
    <WorkspaceLanding
      product={product}
      tenants={tenants}
      analytics={analytics?.kind === "ok" ? analytics.value : undefined}
      switchTo={workspaceSwitchTarget(resolution.value, product)}
    />
  );
}
