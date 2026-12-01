import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { router, type Href } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet } from "react-native";
import { useTheme } from "react-native-paper";
import { AmountSectionCard } from "./amount-section-card";
import { GeneralSettingsCard } from "./general-settings-card";
import { useEqubAmountSettings, useInvalidateSetup } from "./setup-data";
import {
  amountSectionOrder,
  type EqubProfile,
  type SetupFormSection,
  type SetupScope,
} from "./types";

function openForm(section: SetupFormSection) {
  router.push(`/equb/setup-form?section=${section}` as Href);
}

export function SetupScreen({
  scope,
  profile,
  cycleStatus,
  canRead,
  canEdit,
}: {
  scope: SetupScope;
  profile: EqubProfile;
  cycleStatus?: string;
  canRead: boolean;
  canEdit: boolean;
}) {
  const { colors } = useTheme();
  const amounts = useEqubAmountSettings(scope, canRead);
  const invalidate = useInvalidateSetup(scope);

  if (!canRead) {
    return (
      <WorkspaceMessage
        title="Setup unavailable"
        description="You do not have permission to view this Equb's setup."
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={amounts.isRefetching}
          onRefresh={() => void invalidate()}
        />
      }
    >
      {canEdit && cycleStatus === "READY" ? (
        <Text
          disableTranslation
          className="rounded-xl p-3 text-sm"
          style={{
            backgroundColor: colors.secondaryContainer,
            color: colors.onSecondaryContainer,
          }}
        >
          This cycle has not started yet. Saving the general settings starts it.
        </Text>
      ) : null}
      <GeneralSettingsCard
        profile={profile}
        onEdit={canEdit ? () => openForm("general") : undefined}
      />
      {amounts.isLoading ? (
        <WorkspaceLoading label="Loading amount settings..." />
      ) : amounts.error || !amounts.data ? (
        <WorkspaceMessage
          title="Amount settings unavailable"
          description="We couldn't load penalty and fee amounts. Check your connection and try again."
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
      ) : (
        amountSectionOrder.map((section) => (
          <AmountSectionCard
            key={section}
            section={section}
            settings={amounts.data}
            onEdit={canEdit ? () => openForm(section) : undefined}
          />
        ))
      )}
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
