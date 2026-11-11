import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { hasContextChoice, destinationSwitchLabel, productPath, readTenantContext, readWorkspaceResolution } from "../../../../../lib/workspace";
import { getApiOrigin } from "../../../../../lib/api-origin.ts";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { TenantSettingsWorkflow } from "../../../../../features/platform/tenant-settings-workflow";
import type { TenantSettings } from "../../../../../../../../packages/contracts/src/platform/tenant-settings";

export default async function TenantSettingsPage({ params }: { params: Promise<{ tenantId: string; product: string }> }) {
  const { tenantId, product } = await params;
  if (product !== "edir" && product !== "equb") notFound();
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, product === "edir" ? "EDIR" : "EQUB");
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable") return <ServiceUnavailable />;
  if (context.value.audience === "MEMBER") redirect(productPath(context.value.tenantId, context.value.product));
  const discovery = await readWorkspaceResolution(cookie);
  if (discovery.kind === "unauthenticated") redirect("/login");
  if (discovery.kind === "denied") return <AccessDenied />;
  if (discovery.kind === "unavailable") return <ServiceUnavailable />;
  let settings: TenantSettings;
  try {
    const response = await fetch(`${getApiOrigin()}/api/platform/tenants/${encodeURIComponent(context.value.tenantId)}/settings`, { headers: { cookie }, cache: "no-store" });
    if (response.status === 401) redirect("/login");
    if (response.status === 403) return <AccessDenied />;
    if (!response.ok) return <ServiceUnavailable message="Tenant settings are currently unavailable." />;
    settings = await response.json() as TenantSettings;
  } catch {
    return <ServiceUnavailable message="Tenant settings service is currently unreachable." />;
  }
  return <ContextLanding title={context.value.product} tenantName={context.value.workspaceName ?? context.value.tenantName} tenantId={context.value.tenantId} workspaceId={context.value.workspaceId} audience={context.value.audience} tenantRole={context.value.role} canSwitch={discovery.kind === "ok" && hasContextChoice(discovery.value)} switchLabel={discovery.kind === "ok" ? destinationSwitchLabel(discovery.value) : undefined}>
    <TenantSettingsWorkflow initial={settings} />
  </ContextLanding>;
}
