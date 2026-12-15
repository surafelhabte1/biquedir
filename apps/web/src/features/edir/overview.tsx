import { EdirWorkflow } from "./workflow";
import { loadEdirPage } from "./page-data";
import { EdirDashboard } from "./demo-dashboard";
import { productPath, readWorkspaceResolution } from "../../lib/workspace";
import { shortWorkspacePath } from "../../lib/workspace-url";
import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";
import { getApiOrigin } from "../../lib/api-origin";
import { EmptyState, Notice } from "../../components/ui";
export async function EdirOverview({
  tenantId,
  cookie,
  workspaceId,
  view = "overview",
  after,
  focusMembershipId,
  focusFamilyRequestId,
}: {
  tenantId: string;
  cookie: string;
  workspaceId?: string;
  view?: "overview" | "members";
  after?: string;
  focusMembershipId?: string;
  focusFamilyRequestId?: string;
}) {
  if (view === "overview") {
    const workspaceQuery = workspaceId ? `?edir=${encodeURIComponent(workspaceId)}` : "";
    let dashboard: EdirContracts.Dashboard | null = null;
    let smsLimitReached = false;
    let dashboardError = false;
    if (workspaceId) {
      try {
        const [response, subscriptionResponse] = await Promise.all([
          fetch(`${getApiOrigin()}/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/dashboard`, { headers: { cookie }, cache: "no-store" }),
          fetch(`${getApiOrigin()}/api/platform/tenants/${encodeURIComponent(tenantId)}/subscription?product=EDIR&workspaceId=${encodeURIComponent(workspaceId)}`, { headers: { cookie }, cache: "no-store" }).catch(() => null),
        ]);
        if (!response.ok) throw new Error("Dashboard request failed.");
        dashboard = await response.json() as EdirContracts.Dashboard;
        if (subscriptionResponse?.ok) {
          const subscription = await subscriptionResponse.json() as { subscriptions?: Array<{ workspaceId: string; plan?: { includedSms: number | null; usage?: { smsRemainingThisPeriod?: number | null } } | null }> };
          const plan = subscription.subscriptions?.find((item) => item.workspaceId === workspaceId)?.plan;
          smsLimitReached = plan?.includedSms != null && plan.usage?.smsRemainingThisPeriod === 0;
        }
      } catch {
        dashboardError = true;
      }
    }
    // Dashboard links use the short /edir/ED_0037/... form when the EDIR's code is known.
    const resolution = workspaceId ? await readWorkspaceResolution(cookie) : null;
    const code = resolution?.kind === "ok" ? resolution.value.workspaces.find((item) => item.product === "EDIR" && item.workspaceId === workspaceId)?.organizationCode : undefined;
    const path = code ? shortWorkspacePath("edir", code) : productPath(tenantId, "EDIR");
    const linkQuery = code ? "" : workspaceQuery;
    return (
      <div className="ui-workflow edir-workflow">
        {dashboardError ? <Notice tone="error">We couldn't load the EDIR dashboard. Refresh the page to try again.</Notice> : dashboard ? <EdirDashboard
          dashboard={dashboard}
          membersHref={`${path}/members${linkQuery}`}
          contributionsHref={`${path}/contributions${linkQuery}`}
          obligationsHref={`${path}/obligations${linkQuery}`}
          benefitsHref={`${path}/benefits${linkQuery}`}
          governanceHref={`${path}/governance${linkQuery}`}
          subscriptionHref={`${path}/subscription${linkQuery}`}
          smsLimitReached={smsLimitReached}
        /> : <EmptyState title="No EDIR workspace selected">Select an EDIR workspace to view its dashboard.</EmptyState>}
      </div>
    );
  }
  const data = await loadEdirPage(cookie, tenantId, workspaceId, after);
  return (
    <EdirWorkflow
      key={`${tenantId}:${data.workspace?.workspaceId}:${view}:${after ?? "first"}`}
      tenantId={tenantId}
      data={data}
      view={view}
      after={after}
      focusMembershipId={focusMembershipId}
      focusFamilyRequestId={focusFamilyRequestId}
    />
  );
}
