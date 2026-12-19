import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../workspace/context-view";
import { productPath, readTenantContext } from "../../lib/workspace";
import { getApiOrigin } from "../../lib/api-origin";
import { EdirContributions } from "./contributions";

type FinancePage = {
  memberName?: string;
  schedule: { version: number; amount: string; currency: string; interval: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY" | "CUSTOM"; customIntervalDays: number | null; effectiveFrom: string; firstDueDate?: string; collectionTime: string } | null;
  nextContributionDate?: string | null;
  advancePayments?: { membershipId: string; amount: string; paidAt: string; paymentMethod: string; status: string }[];
  eligibleMembershipIds?: string[];
  schedules?: { workspaceId: string; workspaceName: string; amount: string; currency: string; interval: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY" | "CUSTOM"; customIntervalDays: number | null; effectiveFrom: string; firstDueDate?: string; collectionTime: string }[];
  members: { membershipId: string; memberNumber: string; memberName: string }[];
  obligations: { obligationId: string; batchId?: string | null; scheduleId?: string | null; scheduleInterval?: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY" | "CUSTOM" | null; scheduleCustomIntervalDays?: number | null; membershipId: string; memberNumber: string; memberName: string; type: string; reason: string | null; periodStart: string | null; periodEnd: string | null; dueDate: string; createdAt?: string; amount: string; allocatedAmount: string; outstandingAmount: string; currency: string; status: string; payments: { amount: string; paidAt: string; method: string; reference: string | null; evidence?: { fileId: string; filename: string; mediaType: string }[] }[] }[];
  paymentRequests?: { requestId: string; obligationId: string; membershipId?: string; memberNumber?: string; memberName?: string; workspaceName?: string; type: string; amount: string; currency: string; paymentMethod: string; paidAt: string; externalReference: string | null; memberNote: string | null; evidenceFileId?: string | null; evidenceFilename?: string | null; evidenceMediaType?: string | null; status: string; submittedAt: string; reviewNote: string | null }[];
  eventAssistance?: { assignmentId: string; workspaceName: string; affectedHousehold: string; subjectName: string; activityType: string; assignmentRole?: "COORDINATOR" | "MEMBER"; coordinatorMembershipId?: string | null; scheduledDate: string | null; note: string | null; status: string }[];
  eventAssistanceLoadError?: boolean;
  generatedCount?: number;
};

export async function EdirFinancePage({ params, searchParams, view, standalonePage }: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ edir?: string; focusPaymentRequest?: string; focusObligation?: string }>;
  view: "contributions" | "obligations";
  standalonePage?: "assigned-activities";
}) {
  const { tenantId } = await params;
  const query = await searchParams;
  const requested = typeof query.edir === "string" ? query.edir : undefined;
  const focusPaymentRequestId = typeof query.focusPaymentRequest === "string" ? query.focusPaymentRequest : undefined;
  const focusObligationId = typeof query.focusObligation === "string" ? query.focusObligation : undefined;
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, "EDIR", requested);
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable") return <ServiceUnavailable />;
  if (context.value.audience === "ADMIN" && !requested && context.value.workspaceId) redirect(`${productPath(context.value.tenantId, "EDIR")}/${view}?edir=${encodeURIComponent(context.value.workspaceId)}`);
  const memberView = context.value.audience === "MEMBER";
  let initial: FinancePage = { schedule: null, schedules: [], members: [], obligations: [], eventAssistance: [] };
  let loadError = false;
  let canRecordContributions = false;
  let canConfigureContributionSchedule = false;
  let canManageOneOffObligations = false;
  if (memberView) {
    const response = await fetch(`${getApiOrigin()}/api/member-portal/${encodeURIComponent(context.value.tenantId)}/EDIR/contributions`, { headers: { cookie }, cache: "no-store" }).catch(() => null);
    if (!response?.ok) loadError = true;
    else {
      const memberData = await response.json() as { personName: string; schedules: NonNullable<FinancePage["schedules"]>; obligations: FinancePage["obligations"] } & Pick<FinancePage, "paymentRequests" | "eventAssistance">;
      initial.memberName = memberData.personName;
      initial.schedules = memberData.schedules;
      initial.obligations = memberData.obligations;
      initial.paymentRequests = memberData.paymentRequests ?? [];
      initial.eventAssistance = memberData.eventAssistance ?? [];
    }
  } else if (context.value.workspaceId) {
    const prefix = `${getApiOrigin()}/api/edir/tenants/${encodeURIComponent(context.value.tenantId)}/workspaces`;
    const actionsResponse = await fetch(`${prefix}/available-actions?workspaceId=${encodeURIComponent(context.value.workspaceId)}`, { headers: { cookie }, cache: "no-store" }).catch(() => null);
    if (!actionsResponse?.ok) loadError = true;
    else {
      const actions = await actionsResponse.json() as { readContributions?: boolean; recordContributions?: boolean; configureContributionSchedule?: boolean; manageOneOffObligations?: boolean };
      canRecordContributions = !!actions.recordContributions;
      canConfigureContributionSchedule = !!actions.configureContributionSchedule;
      canManageOneOffObligations = !!actions.manageOneOffObligations;
      if (!actions.readContributions) loadError = true;
      else {
        const response = await fetch(`${prefix}/${encodeURIComponent(context.value.workspaceId)}/contributions`, { headers: { cookie }, cache: "no-store" }).catch(() => null);
        if (!response?.ok) loadError = true;
        else initial = await response.json() as FinancePage;
      }
    }
  } else loadError = true;
  const title = standalonePage === "assigned-activities" ? "Duty Rotation" : view === "contributions" ? "Contributions" : "Penalty Fee";
  return <ContextLanding title="EDIR" tenantName={memberView ? initial.memberName : context.value.workspaceName ?? context.value.tenantName} tenantId={context.value.tenantId} workspaceId={context.value.workspaceId ?? undefined} audience={context.value.audience} tenantRole={context.value.role} membershipRole={context.value.membershipRole} pageTitle={memberView && standalonePage !== "assigned-activities" ? `My ${title}` : title}>
    <EdirContributions key={`${context.value.tenantId}:${context.value.workspaceId ?? "member"}:${view}:${standalonePage ?? "register"}`} tenantId={context.value.tenantId} workspaceId={context.value.workspaceId ?? undefined} memberView={memberView} canRecordContributions={canRecordContributions} canConfigureContributionSchedule={canConfigureContributionSchedule} canManageOneOffObligations={canManageOneOffObligations} initial={initial} loadError={loadError} view={view} focusPaymentRequestId={focusPaymentRequestId} focusObligationId={focusObligationId} standalonePage={standalonePage} />
  </ContextLanding>;
}
