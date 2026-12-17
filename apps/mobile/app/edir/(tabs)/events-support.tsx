import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { EdirEventsSupport } from "@/src/components/edir/event-support/events-support";
import { MemberEdirEventsSupport } from "@/src/components/edir/event-support/member-events-support";
import { useTenantStore } from "@/src/store/tenant.store";
import { useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirEventsSupportRoute() {
  const tenant = useTenantStore((state) => state.tenant);
  const params = useLocalSearchParams<{
    showOpenCases?: string | string[];
    focusEvent?: string | string[];
  }>();
  const showOpenCases = Array.isArray(params.showOpenCases)
    ? params.showOpenCases[0] === "true"
    : params.showOpenCases === "true";
  const focusEventId = Array.isArray(params.focusEvent)
    ? params.focusEvent[0]
    : params.focusEvent;
  if (tenant?.audience === "MEMBER") {
    return (
      <MemberEdirEventsSupport
        tenantId={tenant.id}
        focusEventId={focusEventId}
        showOpenCases={showOpenCases}
      />
    );
  }

  return (
    <EdirWorkspaceRoute
      selectedTab="events-support"
      title={translateKey(en.edir.eventsupport.eventsAndSupport, "edir.eventsupport.eventsAndSupport")}
      renderContent={({
        data,
        tenantId,
        registerRecordMemberEventAction,
      }) => (
        <EdirEventsSupport
          data={data}
          tenantId={tenantId}
          registerRecordMemberEventAction={registerRecordMemberEventAction}
          showOpenCases={showOpenCases}
          focusEventId={focusEventId}
        />
      )}
    />
  );
}
