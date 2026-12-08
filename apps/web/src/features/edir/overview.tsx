import { EdirWorkflow } from "./workflow";
import { loadEdirPage } from "./page-data";
import { EdirDashboard } from "./demo-dashboard";
import { productPath } from "../../lib/workspace";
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
    const path = productPath(tenantId, "EDIR");
    return (
      <div className="ui-workflow edir-workflow">
        {dashboardError ? <Notice tone="error">We couldn't load the EDIR dashboard. Refresh the page to try again.</Notice> : dashboard ? <EdirDashboard
          dashboard={dashboard}
          membersHref={`${path}/members${workspaceQuery}`}
          contributionsHref={`${path}/contributions${workspaceQuery}`}
          obligationsHref={`${path}/obligations${workspaceQuery}`}
          benefitsHref={`/workspace/${encodeURIComponent(tenantId)}/edir/benefits${workspaceQuery}`}
          governanceHref={`/workspace/${encodeURIComponent(tenantId)}/edir/governance${workspaceQuery}`}
          subscriptionHref={`${path}/subscription${workspaceQuery}`}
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
