import { InfoRow } from "@/src/components/common/workspace-components";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "react-native-paper";
import { View } from "react-native";
import { scale } from "react-native-size-matters";
import type { Workspace } from "../../../../../../packages/contracts/src/edir";
import { formatDate } from "./format";

export function RegistrationSettingsDetails({
  workspace,
}: {
  workspace: Workspace;
}) {
  const { colors } = useTheme();
  return workspace.rule ? (
    <View className="gap-2">
      <InfoRow label="Initial membership status" value="Active" />
      <InfoRow
        label="Member numbering"
        value={
          workspace.rule.payload.membership.memberNumberAssignment ===
          "SYSTEM_SEQUENTIAL"
            ? "System-assigned, sequential"
            : "Manual"
        }
      />
      <InfoRow label="Settings version" value={String(workspace.rule.version)} />
      <InfoRow label="Effective from" value={formatDate(workspace.rule.effectiveFrom)} />
    </View>
  ) : (
    <Text disableTranslation style={{ color: colors.error, fontSize: scale(12) }}>
      Effective registration settings are unavailable.
    </Text>
  );
}
