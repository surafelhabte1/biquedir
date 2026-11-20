import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { EdirEventsSupport } from "@/src/components/edir/event-support/events-support";

export default function EdirEventsSupportRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="events-support"
      title="Events and support"
      showBackIcon
      renderContent={({ data, tenantId, registerRecordMemberEventAction }) => (
        <EdirEventsSupport
          data={data}
          tenantId={tenantId}
          registerRecordMemberEventAction={registerRecordMemberEventAction}
        />
      )}
    />
  );
}
