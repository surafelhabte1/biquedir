import { EdirWorkflow } from "./workflow";
import { loadEdirPage } from "./page-data";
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
  const data = await loadEdirPage(cookie, tenantId, workspaceId, after);
  return (
    <EdirWorkflow
      key={`${tenantId}:${data.workspace?.workspaceId}:${view}`}
      tenantId={tenantId}
      data={data}
      view={view}
      after={after}
    />
  );
}
