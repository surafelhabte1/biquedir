import { EdirDefaultPage } from "@/src/components/edir/default-page";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";

export default function EdirBylawRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="bylaw"
      title="ByLaw"
      showBackIcon
      renderContent={() => (
        <EdirDefaultPage
          title="ByLaw"
          description="Your organization's bylaws will be available here."
        />
      )}
    />
  );
}
