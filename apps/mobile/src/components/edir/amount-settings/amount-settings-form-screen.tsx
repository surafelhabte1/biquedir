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

function Shell({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header title="Amount settings" showBackIcon />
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
  const amounts = useFixedAmountSettings(scope, canManage && valid && !isSchedule);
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
          title="Not allowed"
          description="You do not have permission to change this organization's amount settings."
        />
      </Shell>
    );
  }

  if (!valid) {
    return (
      <Shell>
        <WorkspaceMessage
          title="Unknown setting"
          description="This amount setting could not be found."
        />
      </Shell>
    );
  }

  const query = isSchedule ? schedule : amounts;
  if (query.isLoading) {
    return (
      <Shell>
        <WorkspaceLoading label="Loading amount settings..." />
      </Shell>
    );
  }
  if (query.error) {
    return (
      <Shell>
        <WorkspaceMessage
          title="Amount settings unavailable"
          description="We couldn't load the current values. Go back and try again."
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
