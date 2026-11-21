import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { router, type Href } from "expo-router";
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";

const items: {
  title: string;
  description: string;
  icon: LucideIcon;
  path: Href;
}[] = [
  {
    title: "Income and expenses",
    description: "Review this cycle's recorded income and expenses.",
    icon: Wallet,
    path: "/equb/income-expense",
  },
  {
    title: "Bylaws",
    description: "View and manage your Equb's rules and their versions.",
    icon: BookOpen,
    path: "/equb/bylaw" as Href,
  },
  {
    title: "Audit log",
    description: "Review important activity in your Equb.",
    icon: ClipboardList,
    path: "/equb/audit-log" as Href,
  },
];

export function More() {
  const { colors } = useTheme();
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {items.map(({ title, description, icon: Icon, path }) => (
        <TouchableOpacity
          key={title}
          accessibilityRole="button"
          accessibilityLabel={title}
          onPress={() => router.push(path)}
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
