import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { router, type Href } from "expo-router";
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  Globe,
  History,
  Settings,
  UserGroup,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import { LanguageSwitcher } from "@/src/components/common/language-switcher";

const items: {
  title: string;
  description: string;
  icon: LucideIcon;
  path: Href;
}[] = [
  {
    title: "Members",
    description: "See who is taking part in this cycle.",
    icon: UserGroup,
    path: "/equb/members" as Href,
  },
  {
    title: "Setup",
    description: "Configure this cycle's amounts, schedule and draw style.",
    icon: Settings,
    path: "/equb/setup" as Href,
  },
  {
    title: "Reconcile and close",
    description: "Settle the cycle's books and close it.",
    icon: ClipboardCheck,
    path: "/equb/reconcile" as Href,
  },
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
  {
    title: "History",
    description: "Browse this Equb's past cycles.",
    icon: History,
    path: "/equb/history" as Href,
  },
];

export function More() {
  const { colors } = useTheme();
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.item,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <View
          style={[styles.icon, { backgroundColor: colors.secondaryContainer }]}
        >
          <Globe size={20} color={colors.primary} />
        </View>
        <View style={styles.copy}>
          <Text style={[styles.title, { color: colors.onSurface }]}>
            more.language.title
          </Text>
          <Text
            style={[styles.description, { color: colors.onSurfaceVariant }]}
          >
            more.language.current
          </Text>
        </View>
        <LanguageSwitcher />
      </View>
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
