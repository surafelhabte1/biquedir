import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessDenied, ContextLanding, ServiceUnavailable } from "../workspace/context-view";
import { destinationSwitchLabel, hasContextChoice, productPath, readTenantContext, readWorkspaceResolution } from "../../lib/workspace";
import { getApiOrigin } from "../../lib/api-origin";
import { EdirFinancialRegister, type RegisterData } from "./financial-register";

export async function EdirFinancialRegisterPage({ params, searchParams, direction }: {
  params: Promise<{ tenantId: string }>;
  searchParams: Promise<{ edir?: string }>;
  direction: "INCOME" | "EXPENSE";
}) {
  const { tenantId } = await params;
  const query = await searchParams;
  const requested = typeof query.edir === "string" ? query.edir : undefined;
  const cookie = (await headers()).get("cookie") ?? "";
  const context = await readTenantContext(cookie, tenantId, "EDIR", requested);
  if (context.kind === "unauthenticated") redirect("/login");
  if (context.kind === "denied") return <AccessDenied />;
  if (context.kind === "unavailable") return <ServiceUnavailable />;
  if (context.value.audience !== "ADMIN") return <AccessDenied />;
  if (!requested && context.value.workspaceId) redirect(`${productPath(tenantId, "EDIR")}/${direction === "INCOME" ? "income" : "expenses"}?edir=${encodeURIComponent(context.value.workspaceId)}`);
  const resolution = await readWorkspaceResolution(cookie);
  if (resolution.kind === "unauthenticated") redirect("/login");
  if (resolution.kind === "denied") return <AccessDenied />;
  if (resolution.kind === "unavailable") return <ServiceUnavailable />;
  const workspaceId = context.value.workspaceId;
  let canManage = false;
  let initial: RegisterData = { direction, entries: [], total: "0.00", currency: "ETB" };
  let error = false;
  if (!workspaceId) error = true;
  else {
    const prefix = `${getApiOrigin()}/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces`;
    const [actionsResponse, entriesResponse] = await Promise.all([
      fetch(`${prefix}/available-actions?workspaceId=${encodeURIComponent(workspaceId)}`, { headers: { cookie }, cache: "no-store" }).catch(() => null),
      fetch(`${prefix}/${encodeURIComponent(workspaceId)}/financial-register/${direction === "INCOME" ? "income" : "expenses"}`, { headers: { cookie }, cache: "no-store" }).catch(() => null),
    ]);
    if (!actionsResponse?.ok || !entriesResponse?.ok) error = true;
    else {
      const actions = await actionsResponse.json() as { readContributions?: boolean; recordContributions?: boolean };
      canManage = !!actions.recordContributions;
      if (!actions.readContributions) error = true;
      else initial = await entriesResponse.json() as RegisterData;
    }
  }
  const pageTitle = direction === "INCOME" ? "Income" : "Expenses";
  return <ContextLanding title="EDIR" tenantName={context.value.workspaceName ?? context.value.tenantName} tenantId={tenantId} workspaceId={workspaceId ?? undefined} audience={context.value.audience} tenantRole={context.value.role} canSwitch={hasContextChoice(resolution.value)} switchLabel={destinationSwitchLabel(resolution.value)} pageTitle={pageTitle}>
    {error ? <p className="ui-muted" role="alert">We couldn't load the {pageTitle.toLowerCase()} register. Refresh the page and try again.</p> : workspaceId ? <EdirFinancialRegister key={`${workspaceId}-${direction}`} tenantId={tenantId} workspaceId={workspaceId} direction={direction} initial={initial} canManage={canManage} /> : <p className="ui-muted">Select an EDIR workspace to view its financial register.</p>}
  </ContextLanding>;
}
