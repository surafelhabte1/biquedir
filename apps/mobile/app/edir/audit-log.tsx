import { EdirDefaultPage } from "@/src/components/edir/default-page";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";

export default function EdirAuditLogRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="audit-log"
      title="Audit log"
      showBackIcon
      renderContent={() => (
        <EdirDefaultPage
          title="Audit log"
          description="Organization activity records will be available here."
        />
      )}
    />
  );
}
