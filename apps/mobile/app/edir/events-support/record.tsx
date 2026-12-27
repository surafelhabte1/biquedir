import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "react-native-paper";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import type { EdirData } from "@/src/components/edir/types";
import {
  benefitsQueryKey,
  useWorkspaceEdirBenefits,
} from "@/src/components/edir/event-support/events-support-data";
import { workspaceBase } from "@/src/components/edir/event-support/events-support-model";
import { ReportEventForm } from "@/src/components/edir/event-support/report-event-form";
import { apiRequest } from "@/src/services/api";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

function RecordMemberEventContent({
  tenantId,
  data,
}: {
  tenantId: string;
  data: EdirData;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const workspaceId = data.workspace?.workspaceId ?? "";
  const canRecord = Boolean(data.actions?.updateMembers && workspaceId);
  const query = useWorkspaceEdirBenefits(tenantId, workspaceId, canRecord);

  if (!canRecord) {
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

  if (query.isError || !query.data) {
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

  return (
    <ReportEventForm
      memberships={query.data.memberships}
      tenantId={tenantId}
      workspaceId={workspaceId}
      serverDate={query.data.serverDate}
      onBack={() => router.back()}
      onSubmit={async (input) => {
        await apiRequest(
          `${workspaceBase(tenantId, workspaceId)}/death-events`,
          {
            method: "POST",
            data: input,
          },
        );
        await queryClient.invalidateQueries({
          queryKey: benefitsQueryKey(tenantId, workspaceId),
        });
      }}
    />
  );
}

/** Record a death for one of the workspace's member households. */
export default function RecordMemberEventRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="events-support"
      hideHeader
      title={translateKey(en.workspace.recordMemberEvent)}
      renderContent={({ data, tenantId }) => (
        <RecordMemberEventContent tenantId={tenantId} data={data} />
      )}
    />
  );
}
