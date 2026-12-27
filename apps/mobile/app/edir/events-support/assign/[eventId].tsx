import { router, useLocalSearchParams } from "expo-router";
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
import { AssignObligationForm } from "@/src/components/edir/event-support/assign-obligation-form";
import { apiRequest } from "@/src/services/api";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const firstParam = (value?: string | string[]) =>
  Array.isArray(value) ? value[0] : value;

function AssignObligationRouteContent({
  tenantId,
  eventId,
  assignmentId,
  data,
}: {
  tenantId: string;
  eventId: string;
  assignmentId?: string;
  data: EdirData;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const workspaceId = data.workspace?.workspaceId ?? "";
  const canManage = Boolean(data.actions?.manageGovernance && workspaceId);
  const query = useWorkspaceEdirBenefits(tenantId, workspaceId, canManage);
  const event = query.data?.events.find((item) => item.eventId === eventId);
  const editAssignment = assignmentId
    ? query.data?.eventAssistance?.find(
        (item) => item.assignmentId === assignmentId,
      )
    : undefined;

  if (!canManage) {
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

  if (
    !event ||
    query.isError ||
    !query.data ||
    (assignmentId && !editAssignment)
  ) {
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
    <AssignObligationForm
      event={event}
      assistance={query.data.eventAssistance ?? []}
      tenantId={tenantId}
      workspaceId={workspaceId}
      serverDate={query.data.serverDate}
      onBack={() => router.back()}
      editAssignment={editAssignment}
      onUpdate={async (input) => {
        if (!editAssignment) return;
        await apiRequest(
          `${workspaceBase(tenantId, workspaceId)}/death-events/assistance/${encodeURIComponent(editAssignment.assignmentId)}`,
          { method: "PATCH", data: input },
        );
        await onChanged();
      }}
      onSubmit={async (input) => {
        await apiRequest(
          `${workspaceBase(tenantId, workspaceId)}/death-events/${encodeURIComponent(event.eventId)}/assistance`,
          { method: "POST", data: input },
        );
        await onChanged();
      }}
    />
  );
}

/** Assign an obligation for a report, or edit one assignment (?assignmentId=). */
export default function AssignObligationRoute() {
  const params = useLocalSearchParams<{
    eventId?: string | string[];
    assignmentId?: string | string[];
  }>();
  const eventId = firstParam(params.eventId) ?? "";
  const assignmentId = firstParam(params.assignmentId);

  return (
    <EdirWorkspaceRoute
      selectedTab="events-support"
      hideHeader
      title={translateKey(en.edir.eventsupport.assignObligation)}
      renderContent={({ data, tenantId }) => (
        <AssignObligationRouteContent
          tenantId={tenantId}
          eventId={eventId}
          assignmentId={assignmentId}
          data={data}
        />
      )}
    />
  );
}
