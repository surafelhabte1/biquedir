import { useLocalSearchParams } from "expo-router";
import { useTenantStore } from "@/src/store/tenant.store";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { useTheme } from "react-native-paper";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import {
  useMemberEdirBenefits,
  useWorkspaceEdirBenefits,
} from "@/src/components/edir/event-support/events-support-data";
import { MemberReportedMemberDetails } from "@/src/components/edir/event-support/member-reported-member-details";
import type { EdirData } from "@/src/components/edir/types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

function WorkspaceReportedMemberDetailsRoute({
  tenantId,
  membershipId,
  memberName,
  data,
}: {
  tenantId: string;
  membershipId: string;
  memberName: string;
  data: EdirData;
}) {
  const { colors } = useTheme();
  const workspaceId = data.workspace?.workspaceId ?? "";
  const canReadMembers = Boolean(data.actions?.readMembers && workspaceId);
  const query = useWorkspaceEdirBenefits(tenantId, workspaceId, canReadMembers);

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
    <MemberReportedMemberDetails
      tenantId={tenantId}
      membershipId={membershipId}
      memberName={memberName}
      events={query.data.events}
      cases={query.data.cases}
      memberships={query.data.memberships}
      refreshing={query.isFetching}
      onRefresh={() => void query.refetch()}
    />
  );
}

export default function MemberReportedMemberDetailsRoute() {
  const { colors } = useTheme();
  const tenant = useTenantStore((state) => state.tenant);
  const params = useLocalSearchParams<{
    membershipId?: string | string[];
    memberName?: string | string[];
  }>();
  const membershipId = Array.isArray(params.membershipId)
    ? params.membershipId[0]
    : params.membershipId;
  const memberName = Array.isArray(params.memberName)
    ? params.memberName[0]
    : params.memberName;
  const tenantId = tenant?.id ?? "";
  const query = useMemberEdirBenefits(tenantId, tenant?.audience === "MEMBER");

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
          <WorkspaceReportedMemberDetailsRoute
            tenantId={workspaceTenantId}
            membershipId={membershipId ?? ""}
            memberName={memberName ?? ""}
            data={data}
          />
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

  if (!membershipId || query.isError || !query.data) {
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
    <MemberReportedMemberDetails
      tenantId={tenantId}
      membershipId={membershipId}
      memberName={memberName ?? ""}
      events={query.data.events}
      cases={query.data.cases}
      memberships={query.data.memberships}
      refreshing={query.isFetching}
      onRefresh={() => void query.refetch()}
    />
  );
}
