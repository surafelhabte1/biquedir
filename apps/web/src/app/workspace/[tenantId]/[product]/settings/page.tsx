import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { hasContextChoice, destinationSwitchLabel, readTenantContext, readWorkspaceResolution } from "../../../../../lib/workspace";
import { AccessDenied, ContextLanding } from "../../../../../features/workspace/context-view";
import { TenantSettingsWorkflow } from "../../../../../features/platform/tenant-settings-workflow";
import type { TenantSettings } from "../../../../../../../../packages/contracts/src/platform/tenant-settings";

export default async function TenantSettingsPage({ params }: { params: Promise<{ tenantId: string; product: string }> }) {
  const { tenantId, product } = await params;
  if (product !== "edir" && product !== "equb") notFound();
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, product === "edir" ? "EDIR" : "EQUB");
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  const discovery = await readWorkspaceResolution(cookie);
  if (discovery.kind === "unauthenticated") redirect("/login");
  const origin = process.env.BIQUEDIR_API_ORIGIN ?? "http://localhost:3000";
  const response = await fetch(`${origin}/api/platform/tenants/${encodeURIComponent(context.value.tenantId)}/settings`, { headers: { cookie }, cache: "no-store" });
  if (response.status === 401) redirect("/login");
  if (response.status === 403) return <AccessDenied />;
  if (!response.ok) throw new Error("Tenant settings are unavailable.");
  const settings = await response.json() as TenantSettings;
  return <ContextLanding title={context.value.product} tenantName={context.value.tenantName} tenantId={context.value.tenantId} canSwitch={discovery.kind === "ok" && hasContextChoice(discovery.value)} switchLabel={discovery.kind === "ok" ? destinationSwitchLabel(discovery.value) : undefined}>
    <TenantSettingsWorkflow initial={settings} />
  </ContextLanding>;
}
