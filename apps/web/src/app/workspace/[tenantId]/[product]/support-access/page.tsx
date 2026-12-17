import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { WorkspaceSupportAccess } from "../../../../../features/support-access/support-access";
import { readTenantContext } from "../../../../../lib/workspace";

type Props = { params: Promise<{ tenantId: string; product: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Officers answer platform support requests for their EDIR or EQUB. */
export default async function WorkspaceSupportAccessPage(props: Props) {
  const { tenantId, product: productParam } = await props.params;
  const product = productParam.toUpperCase();
  if (product !== "EDIR" && product !== "EQUB") return <AccessDenied />;
  const query = await props.searchParams;
  const requestedValue = product === "EDIR" ? query.edir : query.equb;
  const requested = typeof requestedValue === "string" ? requestedValue : undefined;
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, product, requested);
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable") return <ServiceUnavailable />;
  if (context.value.audience !== "ADMIN" || !context.value.workspaceId) return <AccessDenied />;
  return (
    <ContextLanding
      title={product}
      tenantName={context.value.workspaceName ?? context.value.tenantName}
      tenantId={tenantId}
      workspaceId={context.value.workspaceId}
      audience={context.value.audience}
      tenantRole={context.value.role}
      membershipRole={context.value.membershipRole}
      pageTitle="Support access"
    >
      <WorkspaceSupportAccess tenantId={tenantId} product={product} workspaceId={context.value.workspaceId} />
    </ContextLanding>
  );
}
