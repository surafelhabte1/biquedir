import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { router } from "expo-router";
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Landmark,
  Settings,
  UserGroup,
  type LucideIcon,
} from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { Workspace } from "../../../../../packages/contracts/src/edir";
import { RegistrationSettingsDetails } from "./dashboard/registration-settings-details";

type MoreMenuItem = {
  title: string;
  description: string;
  icon: LucideIcon;
  onPress: () => void;
};

const items = [
  {
    title: "Members",
    description: "Browse and manage your organization's members.",
    icon: UserGroup,
    path: "/edir/members",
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

export function EdirMore({ workspace }: { workspace: Workspace | null }) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const menuItems: MoreMenuItem[] = items.map(({ path, ...item }) => ({
    ...item,
    onPress: () => router.push(path),
  }));

  if (workspace) {
    menuItems.push({
      title: "Registration configuration",
      description: "View the registration settings currently in effect.",
      icon: Settings,
      onPress: () =>
        openBottomSheet({
          title: (
            <View className="flex-1 gap-1">
              <Text
                disableTranslation
                className="text-sm"
                style={{
                  color: colors.onSurface,
                  fontFamily: "PlusJakartaSansSemiBold",
                }}
              >
                Registration configuration
              </Text>
              <Text
                disableTranslation
                className="text-xs"
                style={{ color: colors.onSurfaceVariant }}
              >
                View the registration settings currently in effect.
              </Text>
            </View>
          ),
          children: (
            <View className="mx-4">
              <RegistrationSettingsDetails workspace={workspace} />
            </View>
          ),
          snapPoints: ["50%"],
          containerStyle: {
            header: { paddingHorizontal: 10 },
            body: { paddingHorizontal: 10 },
          },
        }),
    });
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {menuItems.map(({ title, description, icon: Icon, onPress }) => (
        <TouchableOpacity
          key={title}
          onPress={onPress}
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
