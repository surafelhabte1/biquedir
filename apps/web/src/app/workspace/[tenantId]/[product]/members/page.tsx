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
import { productPath } from "../../../../../lib/workspace";
export default async function MembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string; product: string }>;
  searchParams: Promise<{ edir?: string; after?: string; focusMembership?: string; focusFamilyRequest?: string }>;
}) {
  const { tenantId, product } = await params;
  if (product !== "edir") notFound();
  const query = await searchParams;
  const workspaceId = typeof query.edir === "string" ? query.edir : undefined;
  const cookie = (await headers()).get("cookie") ?? "";
  const result = await readTenantContext(cookie, tenantId, "EDIR", workspaceId);
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "denied") return <AccessDenied />;
  if (result.kind === "unavailable") return <ServiceUnavailable />;
  if (!workspaceId && result.value.workspaceId) {
    redirect(`${productPath(result.value.tenantId, "EDIR")}/members?edir=${encodeURIComponent(result.value.workspaceId)}`);
  }
  if (result.value.audience === "MEMBER") redirect(productPath(result.value.tenantId, "EDIR"));
  const discovery = await readWorkspaceResolution(cookie);
  if (discovery.kind === "unauthenticated") redirect("/login");
  if (discovery.kind === "denied") return <AccessDenied />;
  if (discovery.kind === "unavailable") return <ServiceUnavailable />;
  return (
    <ContextLanding
      title="EDIR"
      tenantName={result.value.workspaceName ?? result.value.tenantName}
      tenantId={result.value.tenantId}
      workspaceId={result.value.workspaceId ?? workspaceId}
      audience={result.value.audience}
      tenantRole={result.value.role}
      canSwitch={discovery.kind === "ok" && hasContextChoice(discovery.value)}
      switchLabel={discovery.kind === "ok" ? destinationSwitchLabel(discovery.value) : undefined}
    >
      <EdirOverview
        tenantId={result.value.tenantId}
        cookie={cookie}
        workspaceId={result.value.workspaceId ?? workspaceId}
        view="members"
        after={typeof query.after === "string" ? query.after : undefined}
        focusMembershipId={typeof query.focusMembership === "string" ? query.focusMembership : undefined}
        focusFamilyRequestId={typeof query.focusFamilyRequest === "string" ? query.focusFamilyRequest : undefined}
      />
    </ContextLanding>
  );
}
