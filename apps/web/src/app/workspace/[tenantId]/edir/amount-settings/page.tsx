import { T } from "../../../../../i18n/t";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../../../../../features/workspace/context-view";
import { EdirContributionScheduleSettings, EdirFinancialAmountSettings, type FixedAmountSettings } from "../../../../../features/edir/financial-amount-settings";
import { productPath, readTenantContext } from "../../../../../lib/workspace";
import { getApiOrigin } from "../../../../../lib/api-origin";

const emptySettings: FixedAmountSettings = {
  obligationAmounts: { PENALTY: "", ACCIDENT: "", DONATION: "", EVENT: "" },
  penaltyAmounts: { MEETING_ABSENCE: "", LATE_CONTRIBUTION: "" },
  supportAmounts: { HEAD_OF_HOUSEHOLD: "", SPOUSE: "", CHILD: "", FATHER: "", MOTHER: "" },
  customObligationAmounts: [],
  customSupportAmounts: [],
};

export default async function EdirAmountSettingsPage({ params, searchParams }: { params: Promise<{ tenantId: string }>; searchParams: Promise<{ edir?: string }> }) {
  const { tenantId } = await params;
  const query = await searchParams;
  const requested = typeof query.edir === "string" ? query.edir : undefined;
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, "EDIR", requested);
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable") return <ServiceUnavailable />;
  if (context.value.audience !== "ADMIN") return <AccessDenied />;
  if (!requested && context.value.workspaceId) redirect(`${productPath(tenantId, "EDIR")}/amount-settings?edir=${encodeURIComponent(context.value.workspaceId)}`);
  const workspaceId = context.value.workspaceId;
  let initial = emptySettings;
  let loadError = false;
  let schedule: { version: number; amount: string; currency: string; interval: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY" | "CUSTOM"; customIntervalDays: number | null; effectiveFrom: string; latestEffectiveFrom?: string; firstDueDate?: string; collectionTime: string } | null = null;
  let scheduleLoadError = false;
  if (workspaceId) {
    const prefix = `${getApiOrigin()}/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}`;
    const [settingsResponse, contributionsResponse] = await Promise.all([
      fetch(`${prefix}/financial-amount-settings`, { headers: { cookie }, cache: "no-store" }).catch(() => null),
      fetch(`${prefix}/contributions`, { headers: { cookie }, cache: "no-store" }).catch(() => null),
    ]);
    if (!settingsResponse?.ok) loadError = true;
    else initial = await settingsResponse.json() as FixedAmountSettings;
    if (!contributionsResponse?.ok) scheduleLoadError = true;
    else schedule = (await contributionsResponse.json() as { schedule?: typeof schedule }).schedule ?? null;
  }
  return <ContextLanding title="EDIR" tenantName={context.value.workspaceName ?? context.value.tenantName} tenantId={tenantId} workspaceId={workspaceId ?? undefined} audience={context.value.audience} tenantRole={context.value.role} membershipRole={context.value.membershipRole} pageTitle="Amount settings">
    {workspaceId ? <><EdirContributionScheduleSettings tenantId={tenantId} workspaceId={workspaceId} initial={schedule} loadError={scheduleLoadError} />{loadError ? <p className="ui-muted" role="alert"><T text="We couldn't load EDIR amount settings. Refresh and try again." /></p> : <EdirFinancialAmountSettings tenantId={tenantId} workspaceId={workspaceId} initial={initial} />}</> : <p className="ui-muted"><T text="Select an EDIR workspace to configure its amounts." /></p>}
  </ContextLanding>;
}
