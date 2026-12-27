import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { router, type Href } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet } from "react-native";
import { useTheme } from "react-native-paper";
import { AmountSectionCard } from "./amount-section-card";
import {
  useContributionSchedule,
  useFixedAmountSettings,
  type AmountSettingsScope,
} from "./amount-settings-data";
import { ContributionScheduleCard } from "./contribution-schedule-card";
import {
  amountSectionOrder,
  type AmountSettingsFormSection,
  type ContributionSchedule,
  type FixedAmountSettings,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import { useMemberContributions } from "../contributions/member-contribution-data";

function openForm(section: AmountSettingsFormSection) {
  router.push({
    pathname: "/edir/amount-settings-form",
    params: { section },
  } as Href);
}

function AmountSettingsContent({
  settings,
  schedule,
  scheduleLoadError,
  canManage,
  refreshing,
  onRefresh,
}: {
  settings: FixedAmountSettings;
  schedule: ContributionSchedule | null;
  scheduleLoadError: boolean;
  canManage: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <ContributionScheduleCard
        schedule={schedule}
        loadError={scheduleLoadError}
        onEdit={
          canManage && !scheduleLoadError
            ? () => openForm("schedule")
            : undefined
        }
      />
      {amountSectionOrder.map((section) => (
        <AmountSectionCard
          key={section}
          section={section}
          settings={settings}
          onEdit={canManage ? () => openForm(section) : undefined}
        />
      ))}
    </ScrollView>
  );
}

export function AmountSettingsScreen({
  scope,
  canRead,
  canManage,
  isMember,
}: {
  scope: AmountSettingsScope;
  canRead: boolean;
  canManage: boolean;
  isMember: boolean;
}) {
  const { colors } = useTheme();
  const memberContributions = useMemberContributions(scope.tenantId, isMember);
  const amounts = useFixedAmountSettings(scope, canRead && !isMember);
  const schedule = useContributionSchedule(scope, canRead && !isMember);

  if (!canRead && !isMember) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.amountsettings.amountSettingsUnavailable)}
        description={translateKey(
          en.edir.amountsettings
            .youDoNotHavePermissionToViewThisOrganizationsAmountSettings,
        )}
      />
    );
  }

  if (isMember) {
    if (memberContributions.isLoading) {
      return (
        <WorkspaceLoading
          label={translateKey(en.edir.amountsettings.loadingAmountSettings)}
        />
      );
    }

    if (memberContributions.error || !memberContributions.data) {
      return (
        <WorkspaceMessage
          title={translateKey(en.edir.amountsettings.amountSettingsUnavailable)}
          description={translateKey(
            en.edir
              .weCouldnTLoadEdirAmountSettingsCheckYourConnectionAndTryAgain,
          )}
          action={
            <Button
              title={translateKey(en.common.tryAgain)}
              onPress={() => void memberContributions.refetch()}
              loading={memberContributions.isFetching}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          }
        />
      );
    }

    const memberSettings = memberContributions.data.amountSettings.find(
      (item) => item.workspaceId === scope.workspaceId,
    );
    if (!memberSettings) {
      return (
        <WorkspaceMessage
          title={translateKey(en.edir.amountsettings.amountSettingsUnavailable)}
          description={translateKey(
            en.edir.amountsettings
              .youDoNotHavePermissionToViewThisOrganizationsAmountSettings,
          )}
        />
      );
    }

    const memberSchedule =
      memberContributions.data.schedules.find(
        (item) => item.workspaceId === scope.workspaceId,
      ) ?? null;

    return (
      <AmountSettingsContent
        settings={memberSettings.settings}
        schedule={memberSchedule}
        scheduleLoadError={false}
        canManage={false}
        refreshing={
          memberContributions.isRefetching && !memberContributions.isLoading
        }
        onRefresh={() => void memberContributions.refetch()}
      />
    );
  }

  const refreshing =
    (amounts.isRefetching || schedule.isRefetching) && !amounts.isLoading;

  if (amounts.isLoading || schedule.isLoading) {
    return (
      <WorkspaceLoading
        label={translateKey(en.edir.amountsettings.loadingAmountSettings)}
      />
    );
  }

  if (amounts.error || !amounts.data) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.amountsettings.amountSettingsUnavailable)}
        description={translateKey(
          en.edir.weCouldnTLoadEdirAmountSettingsCheckYourConnectionAndTryAgain,
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void amounts.refetch()}
            loading={amounts.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  }

  return (
    <AmountSettingsContent
      settings={amounts.data}
      schedule={schedule.data ?? null}
      scheduleLoadError={Boolean(schedule.error)}
      canManage={canManage}
      refreshing={refreshing}
      onRefresh={() => {
        void amounts.refetch();
        void schedule.refetch();
      }}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
  },
});
