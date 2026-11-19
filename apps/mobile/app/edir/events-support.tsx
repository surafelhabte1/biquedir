import { EdirDefaultPage } from "@/src/components/edir/default-page";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";

export default function EdirEventsSupportRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="events-support"
      title="Events and support"
      showBackIcon
      renderContent={() => (
        <EdirDefaultPage
          title="Events and support"
          description="Organization events and member support will be available here."
        />
      )}
    />
  );
}
