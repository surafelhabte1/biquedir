import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { Text } from "@/src/components/ui/text";
import { router } from "expo-router";
import { ArrowRight, CalendarDays, ClipboardCheck } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";

const sections = [
  {
    title: "Meetings",
    description: "Browse scheduled meetings and their attendance.",
    icon: CalendarDays,
    path: "/edir/meetings",
  },
  {
    title: "Decisions",
    description: "Review decisions, committees, and office holders.",
    icon: ClipboardCheck,
    path: "/edir/decisions",
  },
] as const;

function MeetingDecisionLinks() {
  const { colors } = useTheme();
  return (
    <View style={styles.content}>
      {sections.map(({ title, description, icon: Icon, path }) => (
        <TouchableOpacity
          key={title}
          onPress={() => router.push(path)}
          accessibilityRole="button"
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          <View
            style={[
              styles.icon,
              { backgroundColor: colors.secondaryContainer },
            ]}
          >
            <Icon size={20} color={colors.primary} />
          </View>
          <View style={styles.copy}>
            <Text
              disableTranslation
              style={[styles.title, { color: colors.onSurface }]}
            >
              {title}
            </Text>
            <Text
              disableTranslation
              style={[styles.description, { color: colors.onSurfaceVariant }]}
            >
              {description}
            </Text>
          </View>
          <ArrowRight size={18} color={colors.onSurfaceVariant} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

export default function EdirMeetingsDecisionsRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="meetings"
      title="Meetings and decisions"
      showBackIcon
      renderContent={() => <MeetingDecisionLinks />}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  card: {
    minHeight: 82,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, gap: 3 },
  title: { fontSize: scale(14), fontFamily: "PlusJakartaSansSemiBold" },
  description: { fontSize: scale(11), lineHeight: scale(16) },
});
