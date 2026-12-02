import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  readWorkspaceResolution,
  readWorkspaceAnalytics,
  readCurrentProfile,
  workspaceContextPath,
  tenantsForProduct,
} from "../../../lib/workspace";
import { AccessDenied, ServiceUnavailable } from "../../../features/workspace/context-view";
import { WorkspaceLanding } from "../../../features/workspace/workspace-landing";

type Product = "EDIR" | "EQUB";
type WorkspaceChoice = {
  tenantId: string;
  tenantName: string;
  product: Product;
  workspaceId: string;
  workspaceName: string;
  role: string;
  audience: "ADMIN" | "MEMBER";
};

export default async function WorkspaceLandingPage({ params }: { params: Promise<{ product: string }> }) {
  const { product: raw } = await params;
  const normalizedProduct = raw.toUpperCase();
  const product: Product | null = normalizedProduct === "EDIR" ? "EDIR" : normalizedProduct === "EQUB" ? "EQUB" : null;
  if (!product) notFound();
  const cookie = (await headers()).get("cookie") ?? "";
  const resolution = await readWorkspaceResolution(cookie);
  if (resolution.kind === "unauthenticated") redirect("/login");
  if (resolution.kind === "denied") return <AccessDenied />;
  if (resolution.kind === "unavailable") return <ServiceUnavailable />;

  const resolvedWorkspaces = resolution.value.workspaces?.filter(workspace => workspace.product === product) ?? [];
  const workspaces: WorkspaceChoice[] = resolvedWorkspaces.length ? resolvedWorkspaces : tenantsForProduct(resolution.value, product).map(tenant => ({
      tenantId: tenant.tenantId,
      tenantName: tenant.name,
      product,
      workspaceId: "",
      workspaceName: tenant.name,
      role: tenant.role ?? "MEMBER",
      audience: tenant.isAdmin ? "ADMIN" as const : "MEMBER" as const,
    }));
  if (!workspaces.length) return <AccessDenied />;
  if (workspaces.length === 1) redirect(workspaceContextPath(workspaces[0]!));

  const [analytics, profile] = await Promise.all([
    workspaces.some(workspace => workspace.audience === "ADMIN") ? readWorkspaceAnalytics(cookie, product) : Promise.resolve(undefined),
    readCurrentProfile(cookie),
  ]);

  return (
    <WorkspaceLanding
      product={product}
      workspaces={workspaces}
      analytics={analytics?.kind === "ok" ? analytics.value : undefined}
      profile={profile}
    />
  );
}
