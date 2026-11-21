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
        title="Amount settings unavailable"
        description="You do not have permission to view this organization's amount settings."
      />
    );
  }

  if (amounts.isLoading || schedule.isLoading) {
    return <WorkspaceLoading label="Loading amount settings..." />;
  }

  if (amounts.error || !amounts.data) {
    return (
      <WorkspaceMessage
        title="Amount settings unavailable"
        description="We couldn't load Edir amount settings. Check your connection and try again."
        action={
          <Button
            title="Try again"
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
        onEdit={canManage && !schedule.error ? () => openForm("schedule") : undefined}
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
