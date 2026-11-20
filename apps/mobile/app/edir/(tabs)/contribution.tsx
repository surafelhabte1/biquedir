import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { EdirDefaultPage } from "@/src/components/edir/default-page";

export default function EdirContributionRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="contribution"
      renderContent={() => (
        <EdirDefaultPage
          title="Contribution"
          description="Contribution tracking for your EDIR organization will be available here."
        />
      )}
    />
  );
}
