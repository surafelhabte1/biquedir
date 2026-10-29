import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  hasContextChoice, destinationSwitchLabel,
  readTenantContext,
  readWorkspaceResolution,
} from "../../../../../lib/workspace";
import {
  AccessDenied,
  ContextLanding,
} from "../../../../../features/workspace/context-view";
import { loadEdirPage } from "../../../../../features/edir/page-data";
import { BylawWorkflow } from "../../../../../features/edir/bylaw-workflow";
export default async function BylawsPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string; product: string }>;
  searchParams: Promise<{ edir?: string }>;
}) {
  const { tenantId, product } = await params;
  if (product !== "edir") notFound();
  const query = await searchParams,
    requested = typeof query.edir === "string" ? query.edir : undefined;
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, "EDIR");
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  const discovery = await readWorkspaceResolution(cookie);
  if (discovery.kind === "unauthenticated") redirect("/login");
  const data = await loadEdirPage(cookie, context.value.tenantId, requested);
  return (
    <ContextLanding
      title="EDIR"
      tenantName={context.value.tenantName}
      tenantId={context.value.tenantId}
      workspaceId={data.workspace?.workspaceId}
      canSwitch={discovery.kind === "ok" && hasContextChoice(discovery.value)}
      switchLabel={discovery.kind === "ok" ? destinationSwitchLabel(discovery.value) : undefined}
    >
      <BylawWorkflow
        key={`${tenantId}:${data.workspace?.workspaceId}`}
        tenantId={context.value.tenantId}
        data={data}
      />
    </ContextLanding>
  );
}
