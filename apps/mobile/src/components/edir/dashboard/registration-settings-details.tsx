import { InfoRow } from "@/src/components/common/workspace-components";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "react-native-paper";
import { View } from "react-native";
import { scale } from "react-native-size-matters";
import type { Workspace } from "../../../../../../packages/contracts/src/edir";
import { formatDate } from "./format";
import { useTranslation } from "react-i18next";

export function RegistrationSettingsDetails({
  workspace,
}: {
  workspace: Workspace;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return workspace.rule ? (
    <View className="gap-2">
      <InfoRow
        label={t("more.registration.initialMembershipStatus")}
        value={t("more.registration.active")}
      />
      <InfoRow
        label={t("more.registration.memberNumbering")}
        value={
          workspace.rule.payload.membership.memberNumberAssignment ===
          "SYSTEM_SEQUENTIAL"
            ? t("more.registration.systemAssignedSequential")
            : t("more.registration.manual")
        }
      />
      <InfoRow
        label={t("more.registration.settingsVersion")}
        value={String(workspace.rule.version)}
      />
      <InfoRow
        label={t("more.registration.effectiveFrom")}
        value={formatDate(workspace.rule.effectiveFrom)}
      />
    </View>
  ) : (
    <Text style={{ color: colors.error, fontSize: scale(12) }}>
      more.registration.unavailable
    </Text>
  );
}
