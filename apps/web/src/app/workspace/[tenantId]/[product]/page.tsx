import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  readTenantContext,
  readMemberPortalDashboard,
  productPath,
} from "../../../../lib/workspace";
import {
  AccessDenied,
  ContextLanding,
  ServiceUnavailable,
} from "../../../../features/workspace/context-view";
import { EdirOverview } from "../../../../features/edir/overview";
import { MemberDashboard } from "../../../../features/workspace/member-dashboard";

export default async function ProductLanding({
  params,
  searchParams,
}: {
  params: Promise<{ tenantId: string; product: string }>;
  searchParams: Promise<{ edir?: string; equb?: string; cycle?: string }>;
}) {
  const { tenantId, product } = await params;
  const { edir, equb, cycle } = await searchParams;
  if (product !== "edir" && product !== "equb") notFound();
  const requestedWorkspaceId = product === "edir"
    ? typeof edir === "string" ? edir : undefined
    : typeof equb === "string" ? equb : undefined;
  const cookie = (await headers()).get("cookie") ?? "";
  const result = await readTenantContext(
    cookie,
    tenantId,
    product === "edir" ? "EDIR" : "EQUB",
    requestedWorkspaceId,
  );
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "denied") return <AccessDenied />;
  if (result.kind === "unavailable") return <ServiceUnavailable />;
  if (!requestedWorkspaceId && result.value.workspaceId) {
    const queryKey = product === "edir" ? "edir" : "equb";
    const extra = product === "equb" && typeof cycle === "string" ? `&cycle=${encodeURIComponent(cycle)}` : "";
    redirect(`${productPath(result.value.tenantId, product === "edir" ? "EDIR" : "EQUB")}?${queryKey}=${encodeURIComponent(result.value.workspaceId)}${extra}`);
  }
  const isEdirMember = result.value.audience === "MEMBER" && product === "edir";
  const memberDashboard = isEdirMember
    ? await readMemberPortalDashboard(cookie, result.value.tenantId, "EDIR")
    : null;
  if (memberDashboard?.kind === "unauthenticated") redirect("/login");
  if (memberDashboard?.kind === "denied") return <AccessDenied />;
  if (memberDashboard?.kind === "unavailable") return <ServiceUnavailable message="Your member dashboard is currently unavailable. Please try again shortly." />;
  const equbView = product === "equb" && result.value.audience === "MEMBER" ? "savings" as const : undefined;
  return (
    <ContextLanding
      title={result.value.product}
      tenantName={isEdirMember && memberDashboard?.kind === "ok"
        ? memberDashboard.value.memberName || memberDashboard.value.personName
        : result.value.workspaceName ?? result.value.tenantName}
      tenantId={result.value.tenantId}
      audience={result.value.audience}
      tenantRole={result.value.role}
      membershipRole={result.value.membershipRole}
      workspaceId={result.value.workspaceId ?? requestedWorkspaceId}
      cycleId={product === "equb" && typeof cycle === "string" ? cycle : undefined}
      equbView={equbView}
      memberUserId={result.value.audience === "MEMBER" ? result.value.userId : undefined}
    >
      {memberDashboard?.kind === "ok" ? <MemberDashboard dashboard={memberDashboard.value} tenantId={result.value.tenantId} /> : product === "edir" ? (
        <EdirOverview
          tenantId={result.value.tenantId}
          cookie={cookie}
          workspaceId={result.value.workspaceId ?? requestedWorkspaceId}
        />
      ) : undefined}
    </ContextLanding>
  );
}
