import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { readTenantContext, readWorkspaceResolution } from "../../../../../lib/workspace";
import {
  AccessDenied,
  ContextLanding,
  ServiceUnavailable,
} from "../../../../../features/workspace/context-view";
import { OrganizationSwitchList } from "../../../../../features/workspace/organization-switch";

export default async function OrganizationsPage({
  params,
}: {
  params: Promise<{ tenantId: string; product: string }>;
}) {
  const { tenantId, product } = await params;
  if (product !== "edir" && product !== "equb") notFound();
  const title = product === "edir" ? "EDIR" : "EQUB";
  const cookie = (await headers()).get("cookie") ?? "";
  const [ctx, resolution] = await Promise.all([
    readTenantContext(cookie, tenantId, title),
    readWorkspaceResolution(cookie),
  ]);
  if (ctx.kind === "unauthenticated") redirect("/login");
  if (ctx.kind === "denied") return <AccessDenied />;
  if (ctx.kind === "unavailable" || resolution.kind !== "ok") return <ServiceUnavailable />;

  return (
    <ContextLanding
      title={title}
      tenantId={ctx.value.tenantId}
      tenantName={ctx.value.workspaceName ?? ctx.value.tenantName}
      workspaceId={ctx.value.workspaceId}
      audience={ctx.value.audience}
      tenantRole={ctx.value.role}
      membershipRole={ctx.value.membershipRole}
      pageTitle="Switch organization"
    >
      <OrganizationSwitchList
        resolution={resolution.value}
        currentTenantId={ctx.value.tenantId}
        currentProduct={title}
      />
    </ContextLanding>
  );
}
