import { EdirWorkflow } from "./workflow";
import { loadEdirPage } from "./page-data";
import { EdirDashboard } from "./demo-dashboard";
import { productPath, workspaceLandingPath } from "../../lib/workspace";
import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";
import { getApiOrigin } from "../../lib/api-origin";
import { BackLink, EmptyState, Notice } from "../../components/ui";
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
    let dashboardError = false;
    if (workspaceId) {
      try {
        const response = await fetch(
          `${getApiOrigin()}/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/dashboard`,
          { headers: { cookie }, cache: "no-store" },
        );
        if (!response.ok) throw new Error("Dashboard request failed.");
        dashboard = await response.json() as EdirContracts.Dashboard;
      } catch {
        dashboardError = true;
      }
    }
    const path = productPath(tenantId, "EDIR");
    return (
      <div className="ui-workflow edir-workflow">
        <BackLink href={workspaceLandingPath("EDIR")} label="Back" />
        {dashboardError ? <Notice tone="error">We couldn't load the EDIR dashboard. Refresh the page to try again.</Notice> : dashboard ? <EdirDashboard
          dashboard={dashboard}
          membersHref={`${path}/members${workspaceQuery}`}
          contributionsHref={`${path}/contributions${workspaceQuery}`}
          obligationsHref={`${path}/obligations${workspaceQuery}`}
          benefitsHref={`/workspace/${encodeURIComponent(tenantId)}/edir/benefits${workspaceQuery}`}
          governanceHref={`/workspace/${encodeURIComponent(tenantId)}/edir/governance${workspaceQuery}`}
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
