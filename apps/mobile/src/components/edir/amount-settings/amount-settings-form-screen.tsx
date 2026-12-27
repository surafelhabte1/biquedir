import { Index as Header } from "@/src/components/common/header";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { AmountSectionForm } from "./amount-section-form";
import {
  useContributionSchedule,
  useFixedAmountSettings,
  useInvalidateAmountSettings,
  type AmountSettingsScope,
} from "./amount-settings-data";
import { ContributionScheduleForm } from "./contribution-schedule-form";
import { amountSections, type AmountSettingsFormSection } from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

function Shell({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header
        title={translateKey(
          en.edir.contributions.amountSettings,
          "edir.contributions.amountSettings",
        )}
        showBackIcon
      />
      {children}
    </View>
  );
}

const isFormSection = (value?: string): value is AmountSettingsFormSection =>
  value === "schedule" || Boolean(value && value in amountSections);

// Loads the current values, then renders the FormWrapper form for one
// section (the contribution schedule or a fixed-amount section).
export function AmountSettingsFormScreen({
  scope,
  section,
  canManage,
}: {
  scope: AmountSettingsScope;
  section?: string;
  canManage: boolean;
}) {
  const valid = isFormSection(section);
  const isSchedule = section === "schedule";
  const amounts = useFixedAmountSettings(
    scope,
    canManage && valid && !isSchedule,
  );
  const schedule = useContributionSchedule(scope, canManage && isSchedule);
  const invalidate = useInvalidateAmountSettings(scope);
  const done = async () => {
    await invalidate();
    router.back();
  };

  if (!canManage) {
    return (
      <Shell>
        <WorkspaceMessage
          title={translateKey(en.common.notAllowed)}
          description={translateKey(
            en.edir.amountsettings
              .youDoNotHavePermissionToChangeThisOrganizationsAmountSettings,
          )}
        />
      </Shell>
    );
  }

  if (!valid) {
    return (
      <Shell>
        <WorkspaceMessage
          title={translateKey(en.edir.amountsettings.unknownSetting)}
          description={translateKey(
            en.edir.amountsettings.thisAmountSettingCouldNotBeFound,
          )}
        />
      </Shell>
    );
  }

  const query = isSchedule ? schedule : amounts;
  if (query.isLoading) {
    return (
      <Shell>
        <WorkspaceLoading
          label={translateKey(en.edir.amountsettings.loadingAmountSettings)}
        />
      </Shell>
    );
  }
  if (query.error) {
    return (
      <Shell>
        <WorkspaceMessage
          title={translateKey(en.edir.amountsettings.amountSettingsUnavailable)}
          description={translateKey(
            en.edir.amountsettings
              .weCouldntLoadTheCurrentValuesGoBackAndTryAgain,
          )}
        />
      </Shell>
    );
  }

  if (isSchedule) {
    return (
      <ContributionScheduleForm
        scope={scope}
        schedule={schedule.data ?? null}
        onDone={done}
      />
    );
  }

  return amounts.data ? (
    <AmountSectionForm
      scope={scope}
      section={section}
      settings={amounts.data}
      onDone={done}
      onCustomDeleted={invalidate}
    />
  ) : null;
}
