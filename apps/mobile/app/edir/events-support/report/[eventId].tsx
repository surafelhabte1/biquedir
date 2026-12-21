import { useLocalSearchParams } from "expo-router";
import { useTenantStore } from "@/src/store/tenant.store";
import { WorkspaceLoading, WorkspaceMessage } from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "react-native-paper";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import type { EdirData } from "@/src/components/edir/types";
import {
  useMemberEdirBenefits,
  memberBenefitsQueryKey,
  useWorkspaceEdirBenefits,
  benefitsQueryKey,
} from "@/src/components/edir/event-support/events-support-data";
import { MemberReportDetailScreen } from "@/src/components/edir/event-support/member-report-detail-screen";
import { WorkspaceReportDetailScreen } from "@/src/components/edir/event-support/workspace-report-detail-screen";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

function WorkspaceReportDetailRouteContent({
  tenantId,
  eventId,
  data,
}: {
  tenantId: string;
  eventId: string;
  data: EdirData;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const workspaceId = data.workspace?.workspaceId ?? "";
  const canReadMembers = Boolean(data.actions?.readMembers && workspaceId);
  const query = useWorkspaceEdirBenefits(
    tenantId,
    workspaceId,
    canReadMembers,
  );
  const event = query.data?.events.find((item) => item.eventId === eventId);

  if (!canReadMembers) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.eventsupport.eventsAndSupportUnavailable)}
        description={translateKey(
          en.edir.eventsupport.youDoNotHavePermissionToViewEdirMemberEvents,
        )}
      />
    );
  }

  if (query.isLoading) {
    return (
      <WorkspaceLoading
        label={translateKey(en.edir.eventsupport.loadingEventsAndSupport)}
      />
    );
  }

  if (!event || query.isError || !query.data) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.eventsupport.eventsAndSupportUnavailable)}
        description={translateKey(
          en.edir.eventsupport
            .weCouldNotLoadEdirEventsAndSupportCheckYourConnectionAndTryAgain,
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void query.refetch()}
            loading={query.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  }

  const onChanged = async () => {
    await queryClient.invalidateQueries({
      queryKey: benefitsQueryKey(tenantId, workspaceId),
    });
  };

  return (
    <WorkspaceReportDetailScreen
      tenantId={tenantId}
      workspaceId={workspaceId}
      event={event}
      data={query.data}
      canManageSupport={Boolean(data.actions?.manageGovernance)}
      refreshing={query.isFetching}
      onRefresh={() => void query.refetch()}
      onChanged={onChanged}
    />
  );
}

export default function MemberReportDetailRoute() {
  const { colors } = useTheme();
  const tenant = useTenantStore((state) => state.tenant);
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    eventId?: string | string[];
  }>();
  const eventId = Array.isArray(params.eventId)
    ? params.eventId[0]
    : params.eventId;
  const tenantId = tenant?.id ?? "";
  const query = useMemberEdirBenefits(
    tenantId,
    tenant?.audience === "MEMBER",
  );

  if (tenant?.audience !== "MEMBER") {
    return (
      <EdirWorkspaceRoute
        selectedTab="events-support"
        hideHeader
        title={translateKey(
          en.edir.eventsupport.eventsAndSupport,
          "edir.eventsupport.eventsAndSupport",
        )}
        renderContent={({ data, tenantId: workspaceTenantId }) => (
          <WorkspaceReportDetailRouteContent
            tenantId={workspaceTenantId}
            eventId={eventId ?? ""}
            data={data}
          />
        )}
      />
    );
  }

  const event = query.data?.events.find((item) => item.eventId === eventId);

  if (query.isLoading) {
    return (
      <WorkspaceLoading
        label={translateKey(en.edir.eventsupport.loadingEventsAndSupport)}
      />
    );
  }

  if (!event || query.isError || !query.data) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.eventsupport.eventsAndSupportUnavailable)}
        description={translateKey(
          en.edir.eventsupport
            .weCouldNotLoadEdirEventsAndSupportCheckYourConnectionAndTryAgain,
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void query.refetch()}
            loading={query.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  }

  const refreshBenefits = async () => {
    await queryClient.invalidateQueries({
      queryKey: memberBenefitsQueryKey(tenantId),
    });
  };

  return (
    <MemberReportDetailScreen
      tenantId={tenantId}
      event={event}
      data={query.data}
      refreshing={query.isFetching}
      onRefresh={() => void query.refetch()}
      onChanged={refreshBenefits}
    />
  );
}
