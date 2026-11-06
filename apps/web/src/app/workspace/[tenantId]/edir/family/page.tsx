import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { MemberFamilyPage } from "../../../../../features/workspace/member-family-page";
import { hasContextChoice, readMemberPortalFamily, readTenantContext, readWorkspaceResolution } from "../../../../../lib/workspace";

export default async function EdiMemberFamilyRoute({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, "EDIR");
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied" || context.kind === "unavailable") return context.kind === "denied" ? <AccessDenied /> : <ServiceUnavailable />;
  if (context.value.audience !== "MEMBER") return <AccessDenied />;

  const [family, resolution] = await Promise.all([
    readMemberPortalFamily(cookie, context.value.tenantId),
    readWorkspaceResolution(cookie),
  ]);
  if (family.kind === "unauthenticated" || resolution.kind === "unauthenticated") redirect("/login");
  if (family.kind === "denied" || resolution.kind === "denied") return <AccessDenied />;
  if (family.kind === "unavailable" || resolution.kind === "unavailable") return <ServiceUnavailable message="Your family information is currently unavailable. Please try again shortly." />;

  return <ContextLanding
    title="EDIR"
    tenantName={family.value.memberName || family.value.personName}
    tenantId={context.value.tenantId}
    audience="MEMBER"
    pageTitle="My Family"
    canSwitch={hasContextChoice(resolution.value)}
  >
    <MemberFamilyPage tenantId={context.value.tenantId} initialData={family.value} />
  </ContextLanding>;
}
