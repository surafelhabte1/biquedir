import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  destinationSwitchLabel, hasContextChoice, productPath,
  readTenantContext, readWorkspaceResolution, workspaceSwitchTarget,
} from "../../../../../lib/workspace";
import { getApiOrigin } from "../../../../../lib/api-origin";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { MemberSavings, type MemberSavingCycle } from "../../../../../features/equb/member-savings";

export default async function MySavingsPage({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, "EQUB");
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable") return <ServiceUnavailable />;
  // Officers manage savings from the cycle-scoped Savings page instead.
  if (context.value.audience !== "MEMBER") redirect(productPath(context.value.tenantId, "EQUB"));

  const resolution = await readWorkspaceResolution(cookie);
  if (resolution.kind === "unauthenticated") redirect("/login");
  if (resolution.kind === "denied") return <AccessDenied />;
  if (resolution.kind === "unavailable") return <ServiceUnavailable />;

  const response = await fetch(
    `${getApiOrigin()}/api/member-portal/${encodeURIComponent(context.value.tenantId)}/EQUB/savings`,
    { headers: { cookie }, cache: "no-store" },
  ).catch(() => null);
  const loadError = !response?.ok;
  const payload = loadError ? { cycles: [] } : (await response!.json() as { cycles: MemberSavingCycle[] });

  return (
    <ContextLanding
      title="EQUB"
      tenantName={context.value.workspaceName ?? context.value.tenantName}
      tenantId={context.value.tenantId}
      audience="MEMBER"
      pageTitle="My Savings"
      canSwitch={hasContextChoice(resolution.value)}
      switchLabel={destinationSwitchLabel(resolution.value)}
      switchTo={workspaceSwitchTarget(resolution.value, "EQUB")}
    >
      <MemberSavings tenantId={context.value.tenantId} cycles={payload.cycles ?? []} loadError={loadError} />
    </ContextLanding>
  );
}
