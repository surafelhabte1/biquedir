import { MemberEdirOverviewScreen } from "@/src/components/edir/dashboard/member-overview-screen";
import { useTenantStore } from "@/src/store/tenant.store";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { Overview } from "@/src/components/edir/overview";

export default function EdirOverviewRoute() {
  const audience = useTenantStore((state) => state.tenant?.audience);
  if (audience === "MEMBER") return <MemberEdirOverviewScreen />;

  return (
    <EdirWorkspaceRoute
      selectedTab="overview"
      renderContent={({ data }) => <Overview data={data} />}
    />
  );
}
