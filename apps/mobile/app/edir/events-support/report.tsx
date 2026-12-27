import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { Index as Header } from "@/src/components/common/header";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import {
  memberBenefitsQueryKey,
  useMemberEdirBenefits,
} from "@/src/components/edir/event-support/events-support-data";
import { ReportEventForm } from "@/src/components/edir/event-support/report-event-form";
import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

/** A member reports a death in their own household. */
export default function MemberReportDeathRoute() {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id ?? "";
  const isMember = tenant?.audience === "MEMBER";
  const query = useMemberEdirBenefits(tenantId, isMember);
  const title = translateKey(en.edir.eventsupport.reportADeath);

  const shell = (content: React.ReactNode) => (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header title={title} onBackPress={() => router.back()} />
      {content}
    </View>
  );

  if (!isMember)
    return shell(
      <WorkspaceMessage
        title={translateKey(en.edir.eventsupport.eventsAndSupportUnavailable)}
        description={translateKey(
          en.edir.eventsupport.memberPortalEventsSupportAccessRequired,
        )}
      />,
    );
  if (query.isLoading)
    return shell(
      <WorkspaceLoading
        label={translateKey(en.edir.eventsupport.loadingEventsAndSupport)}
      />,
    );
  if (query.isError || !query.data)
    return shell(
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
      />,
    );

  const memberships = query.data.memberships.filter(
    (membership) => membership.canReport !== false,
  );
  if (!memberships.length)
    return shell(
      <WorkspaceMessage
        title={translateKey(en.edir.eventsupport.reportUnavailable)}
        description={translateKey(
          en.edir.eventsupport.onlyCurrentHeadCanReport,
        )}
      />,
    );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ReportEventForm
        memberships={memberships}
        tenantId={tenantId}
        serverDate={query.data.serverDate}
        title={title}
        submitLabel={translateKey(en.edir.eventsupport.submitReport)}
        notice={translateKey(en.edir.eventsupport.reportReviewNotice)}
        hideMemberPicker
        onBack={() => router.back()}
        onSubmit={async (input) => {
          await apiRequest(
            `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/death-events`,
            { method: "POST", data: input },
          );
          await queryClient.invalidateQueries({
            queryKey: memberBenefitsQueryKey(tenantId),
          });
        }}
      />
    </View>
  );
}
