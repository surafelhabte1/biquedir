import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import {
  readTenantContext,
  readMemberPortalDashboard,
  readCurrentEqubCycle,
  productPath,
} from "../../../../lib/workspace";
import {
  AccessDenied,
  ContextLanding,
  ServiceUnavailable,
} from "../../../../features/workspace/context-view";
import { EdirOverview } from "../../../../features/edir/overview";
import { MemberDashboard } from "../../../../features/workspace/member-dashboard";
import { MemberOverview } from "../../../../features/equb/member-overview";
import type { MemberSavingCycle } from "../../../../features/equb/member-savings";
import { getApiOrigin } from "../../../../lib/api-origin";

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
  // Single-cycle landing: drop straight into the one current cycle instead of a list.
  // Officers land on Setup while it is still a draft, otherwise its overview; members watch savings.
  const equbWorkspaceId = requestedWorkspaceId ?? result.value.workspaceId;
  // Officers drop straight into the current cycle (Setup while it is still a draft);
  // members stay on this landing, which shows their own EQUB overview below.
  if (product === "equb" && equbWorkspaceId && typeof cycle !== "string" && result.value.audience !== "MEMBER") {
    const current = await readCurrentEqubCycle(cookie, result.value.tenantId, equbWorkspaceId);
    if (current) {
      const inSetup = current.lifecycleStatus === "READY";
      const view = inSetup ? "configuration" : "cycles";
      redirect(`${productPath(result.value.tenantId, "EQUB")}/${view}?equb=${encodeURIComponent(equbWorkspaceId)}&cycle=${encodeURIComponent(current.equbCycleId)}`);
    }
  }
  const isEdirMember = result.value.audience === "MEMBER" && product === "edir";
  const isEqubMember = result.value.audience === "MEMBER" && product === "equb";
  const equbSavings = isEqubMember
    ? await fetch(`${getApiOrigin()}/api/member-portal/${encodeURIComponent(result.value.tenantId)}/EQUB/savings`, { headers: { cookie }, cache: "no-store" })
        .then(response => response.ok ? response.json() as Promise<{ cycles: MemberSavingCycle[] }> : { cycles: [] })
        .catch(() => ({ cycles: [] as MemberSavingCycle[] }))
    : null;
  const memberDashboard = isEdirMember
    ? await readMemberPortalDashboard(cookie, result.value.tenantId, "EDIR")
    : null;
  if (memberDashboard?.kind === "unauthenticated") redirect("/login");
  if (memberDashboard?.kind === "denied") return <AccessDenied />;
  if (memberDashboard?.kind === "unavailable") return <ServiceUnavailable message="Your member dashboard is currently unavailable. Please try again shortly." />;
  const equbView = undefined;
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
    >
      {isEqubMember ? <MemberOverview cycles={equbSavings?.cycles ?? []} tenantId={result.value.tenantId} workspaceId={result.value.workspaceId ?? requestedWorkspaceId} selectedCycleId={typeof cycle === "string" ? cycle : undefined} />
        : memberDashboard?.kind === "ok" ? <MemberDashboard dashboard={memberDashboard.value} tenantId={result.value.tenantId} />
        : product === "edir" ? (
        <EdirOverview
          tenantId={result.value.tenantId}
          cookie={cookie}
          workspaceId={result.value.workspaceId ?? requestedWorkspaceId}
        />
      ) : undefined}
    </ContextLanding>
  );
}
