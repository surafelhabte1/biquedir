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
import { amountSectionOrder, type AmountSettingsFormSection } from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

function openForm(section: AmountSettingsFormSection) {
  router.push({
    pathname: "/edir/amount-settings-form",
    params: { section },
  } as Href);
}

export function AmountSettingsScreen({
  scope,
  canRead,
  canManage,
}: {
  scope: AmountSettingsScope;
  canRead: boolean;
  canManage: boolean;
}) {
  const { colors } = useTheme();
  const amounts = useFixedAmountSettings(scope, canRead);
  const schedule = useContributionSchedule(scope, canRead);
  const refreshing =
    (amounts.isRefetching || schedule.isRefetching) && !amounts.isLoading;

  if (!canRead) {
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
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void amounts.refetch();
            void schedule.refetch();
          }}
        />
      }
    >
      <ContributionScheduleCard
        schedule={schedule.data ?? null}
        loadError={Boolean(schedule.error)}
        onEdit={
          canManage && !schedule.error ? () => openForm("schedule") : undefined
        }
      />
      {amountSectionOrder.map((section) => (
        <AmountSectionCard
          key={section}
          section={section}
          settings={amounts.data}
          onEdit={canManage ? () => openForm(section) : undefined}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
  },
});
