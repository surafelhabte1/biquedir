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
  ServiceUnavailable,
} from "../../../../../features/workspace/context-view";
import { EdirOverview } from "../../../../../features/edir/overview";
export default async function MembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string; product: string }>;
  searchParams: Promise<{ edir?: string; after?: string }>;
}) {
  const { tenantId, product } = await params;
  if (product !== "edir") notFound();
  const query = await searchParams;
  const workspaceId = typeof query.edir === "string" ? query.edir : undefined;
  const cookie = (await headers()).get("cookie") ?? "";
  const result = await readTenantContext(cookie, tenantId, "EDIR");
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "denied") return <AccessDenied />;
  if (result.kind === "unavailable") return <ServiceUnavailable />;
  const discovery = await readWorkspaceResolution(cookie);
  if (discovery.kind === "unauthenticated") redirect("/login");
  if (discovery.kind === "denied") return <AccessDenied />;
  if (discovery.kind === "unavailable") return <ServiceUnavailable />;
  return (
    <ContextLanding
      title="EDIR"
      tenantName={result.value.tenantName}
      tenantId={result.value.tenantId}
      workspaceId={workspaceId}
      canSwitch={discovery.kind === "ok" && hasContextChoice(discovery.value)}
      switchLabel={discovery.kind === "ok" ? destinationSwitchLabel(discovery.value) : undefined}
    >
      <EdirOverview
        tenantId={result.value.tenantId}
        cookie={cookie}
        workspaceId={workspaceId}
        view="members"
        after={typeof query.after === "string" ? query.after : undefined}
      />
    </ContextLanding>
  );
}
