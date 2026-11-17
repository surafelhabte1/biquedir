import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { MemberFamilyPage } from "../../../../../features/workspace/member-family-page";
import { readMemberPortalFamily, readTenantContext } from "../../../../../lib/workspace";

export default async function EdiMemberFamilyRoute({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, "EDIR");
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied" || context.kind === "unavailable") return context.kind === "denied" ? <AccessDenied /> : <ServiceUnavailable />;
  if (context.value.audience !== "MEMBER") return <AccessDenied />;

  const family = await readMemberPortalFamily(cookie, context.value.tenantId);
  if (family.kind === "unauthenticated") redirect("/login");
  if (family.kind === "denied") return <AccessDenied />;
  if (family.kind === "unavailable") return <ServiceUnavailable message="Your family information is currently unavailable. Please try again shortly." />;

  return <ContextLanding
    title="EDIR"
    tenantName={family.value.memberName || family.value.personName}
    tenantId={context.value.tenantId}
    audience="MEMBER"
    tenantRole={context.value.role}
    membershipRole={context.value.membershipRole}
    pageTitle="My Family"
  >
    <MemberFamilyPage tenantId={context.value.tenantId} initialData={family.value} />
  </ContextLanding>;
}
