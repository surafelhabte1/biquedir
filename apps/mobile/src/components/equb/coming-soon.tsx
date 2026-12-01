import { Index as Header } from "@/src/components/common/header";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { WorkspaceMessage } from "./workspace-shared";

/** Placeholder body for Equb screens that are not on mobile yet. */
export function EqubComingSoon({ title }: { title: string }) {
  return (
    <WorkspaceMessage
      title={`${title} is coming soon`}
      description={`${title} is not available in the mobile app yet. Use the web app in the meantime.`}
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
