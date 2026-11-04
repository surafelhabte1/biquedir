import { EdirWorkflow } from "./workflow";
import { loadEdirPage } from "./page-data";
import { EdirDemoDashboard } from "./demo-dashboard";
import { productPath } from "../../lib/workspace";
export async function EdirOverview({
  tenantId,
  cookie,
  workspaceId,
  view = "overview",
  after,
}: {
  tenantId: string;
  cookie: string;
  workspaceId?: string;
  view?: "overview" | "members";
  after?: string;
}) {
  if (view === "overview") {
    const workspaceQuery = workspaceId ? `?edir=${encodeURIComponent(workspaceId)}` : "";
    return (
      <div className="ui-workflow edir-workflow">
        <EdirDemoDashboard membersHref={`${productPath(tenantId, "EDIR")}/members${workspaceQuery}`} />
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
    />
  );
}
