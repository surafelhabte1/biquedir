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
import {
  useEqubAmountSettings,
  useInvalidateSetup,
} from "./setup-data";
import {
  isSetupFormSection,
  type EqubProfile,
  type OfficerRole,
  type SetupScope,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

function Shell({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header
        title={translateKey(en.equb.setup2, "equb.setup2")}
        showBackIcon
      />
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
  cycleOfficerRoles,
  canEdit,
}: {
  scope: SetupScope;
  section?: string;
  profile: EqubProfile;
  cycle: EqubCycle | null;
  cycleOfficerRoles?: OfficerRole[];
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
          title={translateKey(en.common.notAllowed)}
          description={translateKey(
            en.equb
              .youDoNotHavePermissionToChangeThisEqubSSetupOrItsCycleIsFinished,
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
            en.equb.setup.thisSetupSectionCouldNotBeFound,
          )}
        />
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
        cycleOfficerRoles={cycleOfficerRoles}
        allowedFrequencies={cycle?.allowedFrequencies}
        planLimits={cycle?.planLimits}
        onDone={done}
      />
    );
  }

  if (amounts.isLoading) {
    return (
      <Shell>
        <WorkspaceLoading
          label={translateKey(en.edir.amountsettings.loadingAmountSettings)}
        />
      </Shell>
    );
  }
  if (amounts.error || !amounts.data || !isAmounts) {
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
