import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";
import { Index as Header } from "@/src/components/common/header";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { WorkspaceMessage } from "./workspace-shared";

/** Placeholder body for Equb screens that are not on mobile yet. */
export function EqubComingSoon({ title }: { title: string }) {
  return (
    <WorkspaceMessage
      title={i18n.t(translateKey(en.equb.valueIsComingSoon), { value0: title })}
      description={i18n.t(
        translateKey(
          en.equb.valueIsNotAvailableInTheMobileAppYetUseTheWebAppInTheMeantime,
        ),
        { value0: title },
      )}
    />
  );
}

/** Stand-alone route for a screen that is not on mobile yet. */
export function EqubComingSoonRoute({ title }: { title: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Header title={title} showBackIcon />
      <EqubComingSoon title={title} />
    </View>
  );
}
