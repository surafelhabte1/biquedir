import { InfoRow } from "@/src/components/common/workspace-components";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "react-native-paper";
import { View } from "react-native";
import { scale } from "react-native-size-matters";
import type { Workspace } from "../../../../../../packages/contracts/src/edir";
import { formatDate } from "./format";
import { useTranslation } from "react-i18next";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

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
        label={t(translateKey(en.more.registration.initialMembershipStatus, "more.registration.initialMembershipStatus"))}
        value={t(translateKey(en.more.registration.active, "more.registration.active"))}
      />
      <InfoRow
        label={t(translateKey(en.more.registration.memberNumbering, "more.registration.memberNumbering"))}
        value={
          workspace.rule.payload.membership.memberNumberAssignment ===
          "SYSTEM_SEQUENTIAL"
            ? t(translateKey(en.more.registration.systemAssignedSequential, "more.registration.systemAssignedSequential"))
            : t(translateKey(en.more.registration.manual, "more.registration.manual"))
        }
      />
      <InfoRow
        label={t(translateKey(en.more.registration.settingsVersion, "more.registration.settingsVersion"))}
        value={String(workspace.rule.version)}
      />
      <InfoRow
        label={t(translateKey(en.more.registration.effectiveFrom, "more.registration.effectiveFrom"))}
        value={formatDate(workspace.rule.effectiveFrom)}
      />
    </View>
  ) : (
    <Text style={{ color: colors.error, fontSize: scale(12) }}>
      {translateKey(en.more.registration.unavailable)}
    </Text>
  );
}
