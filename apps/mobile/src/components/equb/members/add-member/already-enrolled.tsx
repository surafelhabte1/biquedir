import { Index as Header } from "@/src/components/common/header";
import Button, { buttonMode } from "@/src/components/ui/button";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { WorkspaceMessage } from "../../workspace-shared";
import { resolvedName, type MemberResolution } from "../types";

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
      <Header title="Already in this cycle" showBackIcon />
      <WorkspaceMessage
        title="Already in this cycle"
        description={`${resolvedName(resolution)} already holds ${resolution.enrolledLabel ?? "a position"} in this cycle. To change how much they save, edit their saving instead.`}
        action={
          <Button
            title="Use another number"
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
