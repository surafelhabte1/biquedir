import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { Banner } from "@/src/components/ui/design-kit";
import Button, { buttonMode } from "@/src/components/ui/button";
import { router, type Href } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet } from "react-native";
import { useTheme } from "react-native-paper";
import { AmountSectionCard } from "./amount-section-card";
import { BankAccountsCard, GeneralSettingsCard } from "./general-settings-card";
import { useEqubAmountSettings, useInvalidateSetup } from "./setup-data";
import {
  amountSectionOrder,
  type OfficerRole,
  type EqubProfile,
  type SetupFormSection,
  type SetupScope,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

function openForm(section: SetupFormSection) {
  router.push(`/equb/setup-form?section=${section}` as Href);
}

export function SetupScreen({
  scope,
  profile,
  cycleStatus,
  cycleOfficerRoles,
  canRead,
  canEdit,
}: {
  scope: SetupScope;
  profile: EqubProfile;
  cycleStatus?: string;
  cycleOfficerRoles?: OfficerRole[];
  canRead: boolean;
  canEdit: boolean;
}) {
  const { colors } = useTheme();
  const amounts = useEqubAmountSettings(scope, canRead);
  const invalidate = useInvalidateSetup(scope);

  if (!canRead) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.setup.setupUnavailable)}
        description={translateKey(
          en.equb.youDoNotHavePermissionToViewThisEqubSSetup,
        )}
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
        <Banner
          tone="warning"
          message={translateKey(
            en.equb.setup
              .thisCycleHasNotStartedYetSavingTheGeneralSettingsStartsIt,
          )}
        />
      ) : null}
      <GeneralSettingsCard
        profile={profile}
        cycleOfficerRoles={cycleOfficerRoles}
        onEdit={canEdit ? () => openForm("general") : undefined}
      />
      <BankAccountsCard profile={profile} />
      {amounts.isLoading ? (
        <WorkspaceLoading
          label={translateKey(en.edir.amountsettings.loadingAmountSettings)}
        />
      ) : amounts.error || !amounts.data ? (
        <WorkspaceMessage
          title={translateKey(en.edir.amountsettings.amountSettingsUnavailable)}
          description={translateKey(
            en.equb.setup
              .weCouldntLoadPenaltyAndFeeAmountsCheckYourConnectionAndTryAgain,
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
    gap: 14,
  },
});
