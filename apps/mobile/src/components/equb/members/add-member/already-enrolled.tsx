import i18n from "@/i18n";
import { Index as Header } from "@/src/components/common/header";
import Button, { buttonMode } from "@/src/components/ui/button";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { WorkspaceMessage } from "../../workspace-shared";
import { resolvedName, type MemberResolution } from "../types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

// The number already holds a position in this cycle, so adding is a dead end.
export function AlreadyEnrolled({
  resolution,
  onBack,
}: {
  resolution: MemberResolution;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header
        title={translateKey(en.equb.members.alreadyInThisCycle)}
        showBackIcon
      />
      <WorkspaceMessage
        title={translateKey(en.equb.members.alreadyInThisCycle)}
        description={i18n.t(
          translateKey(
            en.equb
              .valueAlreadyHoldsValueInThisCycleToChangeHowMuchTheySaveEditTheirSavingInstead,
          ),
          {
            value0: resolvedName(resolution),
            value1: resolution.enrolledLabel ?? "a position",
          },
        )}
        action={
          <Button
            title={translateKey(en.equb.members.useAnotherNumber)}
            onPress={onBack}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    </View>
  );
}
