import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  readWorkspaceResolution,
  readWorkspaceAnalytics,
  readCurrentProfile,
  tenantsForProduct,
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

  const [analytics, profile] = await Promise.all([
    tenants.some(tenant => tenant.isAdmin) ? readWorkspaceAnalytics(cookie, product) : Promise.resolve(undefined),
    readCurrentProfile(cookie),
  ]);

  return (
    <WorkspaceLanding
      product={product}
      tenants={tenants}
      analytics={analytics?.kind === "ok" ? analytics.value : undefined}
      profile={profile}
    />
  );
}
