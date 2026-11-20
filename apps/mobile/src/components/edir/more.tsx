import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { router } from "expo-router";
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  HandCoins,
  Landmark,
  LifeBuoy,
  Settings,
  Wallet,
} from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

const items = [
  {
    title: "Events and support",
    description: "Manage organization events and member support.",
    icon: LifeBuoy,
    path: "/edir/events-support",
  },
  {
    title: "Income and expense",
    description: "Review income and expenses for your organization.",
    icon: Wallet,
    path: "/edir/income-expense",
  },
  {
    title: "Amount settings",
    description: "Set contribution, obligation, support and penalty amounts.",
    icon: Settings,
    path: "/edir/amount-settings",
  },
  {
    title: "ByLaw",
    description: "View and manage your organization's bylaws.",
    icon: BookOpen,
    path: "/edir/bylaw",
  },
  {
    title: "Meetings and decisions",
    description: "Browse meetings and recorded governance decisions.",
    icon: Landmark,
    path: "/edir/meetings-decisions",
  },
  {
    title: "Audit log",
    description: "Review important activity in your organization.",
    icon: ClipboardList,
    path: "/edir/audit-log",
  },
] as const;

export function EdirMore() {
  const { colors } = useTheme();

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {items.map(({ title, description, icon: Icon, path }) => (
        <TouchableOpacity
          key={title}
          onPress={() => router.push(path)}
          accessibilityRole="button"
          accessibilityLabel={title}
          style={[
            styles.item,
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 24,
    gap: 10,
  },
  item: {
    minHeight: 76,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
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
  copy: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  description: {
    fontSize: scale(11),
    lineHeight: scale(16),
  },
});
