import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../features/workspace/context-view";
import { AuditLogTable, type AuditLogEntry } from "../../../features/audit/audit-log-table";
import { destinationSwitchLabel, hasContextChoice, readPlatformContext, readWorkspaceResolution } from "../../../lib/workspace";
import { getApiOrigin } from "../../../lib/api-origin";

export default async function PlatformAuditLogPage() {
  const cookie = (await headers()).get("cookie") ?? "";
  const [platform, resolution] = await Promise.all([readPlatformContext(cookie), readWorkspaceResolution(cookie)]);
  if (platform.kind === "unauthenticated" || resolution.kind === "unauthenticated") redirect("/login");
  if (platform.kind === "denied" || resolution.kind === "denied") return <AccessDenied />;
  if (platform.kind === "unavailable" || resolution.kind === "unavailable") return <ServiceUnavailable />;
  const response = await fetch(`${getApiOrigin()}/api/platform/admin-audit`, { headers: { cookie }, cache: "no-store" }).catch(() => null);
  const events = response?.ok ? await response.json() as AuditLogEntry[] : [];
  return <ContextLanding title="Platform Administration" canSwitch={hasContextChoice(resolution.value)} switchLabel={destinationSwitchLabel(resolution.value)} pageTitle="Audit log">
    <AuditLogTable events={events} error={!response?.ok} />
  </ContextLanding>;
}
