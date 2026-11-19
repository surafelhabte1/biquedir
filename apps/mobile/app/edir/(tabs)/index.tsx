import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { Overview } from "@/src/components/edir/overview";

export default function EdirOverviewRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="overview"
      renderContent={({ data }) => <Overview data={data} />}
    />
  );
}
