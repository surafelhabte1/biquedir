import { Index as Header } from "@/src/components/common/header";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import type { EqubCycle } from "../../../../../../packages/contracts/src/equb";
import { AmountSectionForm } from "./amount-section-form";
import { GeneralSettingsForm } from "./general-settings-form";
import { useEqubAmountSettings, useInvalidateSetup } from "./setup-data";
import { isSetupFormSection, type EqubProfile, type SetupScope } from "./types";

function Shell({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header title="Setup" showBackIcon />
      {children}
    </View>
  );
}

// Renders the FormWrapper form for one setup section: general settings, or
// the penalty / fee amounts (which are loaded first).
export function SetupFormScreen({
  scope,
  section,
  profile,
  cycle,
  canEdit,
}: {
  scope: SetupScope;
  section?: string;
  profile: EqubProfile;
  cycle: EqubCycle | null;
  canEdit: boolean;
}) {
  const valid = isSetupFormSection(section);
  const isAmounts = section === "penalties" || section === "fees";
  const amounts = useEqubAmountSettings(scope, canEdit && isAmounts);
  const invalidate = useInvalidateSetup(scope);
  const done = async () => {
    await invalidate();
    router.back();
  };

  if (!canEdit) {
    return (
      <Shell>
        <WorkspaceMessage
          title="Not allowed"
          description="You do not have permission to change this Equb's setup, or its cycle is finished."
        />
      </Shell>
    );
  }

  if (!valid) {
    return (
      <Shell>
        <WorkspaceMessage title="Unknown setting" description="This setup section could not be found." />
      </Shell>
    );
  }

  if (section === "general") {
    return (
      <GeneralSettingsForm
        scope={scope}
        profile={profile}
        cycleId={cycle?.equbCycleId}
        cycleStatus={cycle?.lifecycleStatus}
        allowedFrequencies={cycle?.allowedFrequencies}
        planLimits={cycle?.planLimits}
        onDone={done}
      />
    );
  }

  if (amounts.isLoading) {
    return (
      <Shell>
        <WorkspaceLoading label="Loading amount settings..." />
      </Shell>
    );
  }
  if (amounts.error || !amounts.data || !isAmounts) {
    return (
      <Shell>
        <WorkspaceMessage
          title="Amount settings unavailable"
          description="We couldn't load the current values. Go back and try again."
        />
      </Shell>
    );
  }

  return (
    <AmountSectionForm
      scope={scope}
      section={section}
      settings={amounts.data}
      onDone={done}
      onCustomDeleted={invalidate}
    />
  );
}
