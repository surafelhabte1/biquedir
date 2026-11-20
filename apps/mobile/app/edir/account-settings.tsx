import { EdirDefaultPage } from "@/src/components/edir/default-page";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";

export default function EdirAccountSettingsRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="account-settings"
      title="Account settings"
      showBackIcon
      renderContent={() => (
        <EdirDefaultPage
          title="Account settings"
          description="Organization account settings will be available here."
        />
      )}
    />
  );
}
