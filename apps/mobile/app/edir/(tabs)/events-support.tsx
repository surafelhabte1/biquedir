import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { EdirEventsSupport } from "@/src/components/edir/event-support/events-support";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirEventsSupportRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="events-support"
      title={translateKey(en.edir.eventsupport.eventsAndSupport, "edir.eventsupport.eventsAndSupport")}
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
