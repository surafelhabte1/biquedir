import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { router } from "expo-router";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Globe,
  Landmark,
  Settings,
  UserGroup,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { Workspace } from "../../../../../packages/contracts/src/edir";
import { RegistrationSettingsDetails } from "./dashboard/registration-settings-details";
import {
  useLanguageSheet,
  useLanguageThemeSummary,
} from "@/src/components/common/language-switcher";
import { ProfileSection } from "@/src/components/common/profile-section";
import { SignOutSection } from "@/src/components/common/sign-out-section";
import { useTranslation } from "react-i18next";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { useTenantStore } from "@/src/store/tenant.store";
import { useSubscriptionChairperson } from "@/src/components/subscription/subscription-route-access";

type MoreMenuItem = {
  title: string;
  description: string;
  icon: LucideIcon;
  onPress: () => void;
};

const items = [
  {
    title: translateKey(en.more.members.title, "more.members.title"),
    description: translateKey(
      en.more.members.description,
      "more.members.description",
    ),
    icon: UserGroup,
    path: "/edir/members",
  },
  {
    title: translateKey(
      en.more.amountSettings.title,
      "more.amountSettings.title",
    ),
    description: translateKey(
      en.more.amountSettings.description,
      "more.amountSettings.description",
    ),
    icon: Settings,
    path: "/edir/amount-settings",
  },
  {
    title: translateKey(en.more.bylaw.title, "more.bylaw.title"),
    description: translateKey(
      en.more.bylaw.description,
      "more.bylaw.description",
    ),
    icon: BookOpen,
    path: "/edir/bylaw",
  },
  {
    title: translateKey(en.more.meetings.title, "more.meetings.title"),
    description: translateKey(
      en.more.meetings.description,
      "more.meetings.description",
    ),
    icon: CalendarDays,
    path: "/edir/meetings",
  },
  {
    title: translateKey(en.more.governance.title, "more.governance.title"),
    description: translateKey(
      en.more.governance.description,
      "more.governance.description",
    ),
    icon: Landmark,
    path: "/edir/governance",
  },
  {
    title: translateKey(en.more.auditLog.title, "more.auditLog.title"),
    description: translateKey(
      en.more.auditLog.description,
      "more.auditLog.description",
    ),
    icon: ClipboardList,
    path: "/edir/audit-log",
  },
] as const;

const memberRestrictedPaths = new Set(["/edir/governance", "/edir/audit-log"]);

export function EdirMore({ workspace }: { workspace: Workspace | null }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const openLanguageSheet = useLanguageSheet();
  const languageThemeSummary = useLanguageThemeSummary();
  const tenant = useTenantStore((state) => state.tenant);
  const { isChairperson } = useSubscriptionChairperson(
    tenant?.id,
    tenant?.product === "EDIR" ? "EDIR" : undefined,
    workspace?.workspaceId,
  );
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const isMember = tenant?.role?.toUpperCase() === "MEMBER";
  const menuItems: MoreMenuItem[] = items
    .filter(({ path }) => !isMember || !memberRestrictedPaths.has(path))
    .map(({ path, ...item }) => ({
      ...item,
      onPress: () => router.push(path),
    }));

  if (workspace) {
    if (isChairperson) {
      menuItems.push({
        title: translateKey(
          en.more.subscription.title,
          "more.subscription.title",
        ),
        description: translateKey(
          en.more.subscription.description,
          "more.subscription.description",
        ),
        icon: CreditCard,
        onPress: () =>
          router.push({
            pathname: "/subscription",
            params: { workspaceId: workspace.workspaceId },
          }),
      });
    }

    if (!isMember) {
      menuItems.push({
        title: translateKey(en.more.registration.title),
        description: translateKey(
          en.more.registration.description,
          "more.registration.description",
        ),
        icon: Settings,
        onPress: () =>
          openBottomSheet({
            title: (
              <View className="flex-1 gap-1">
                <Text
                  className="text-sm"
                  style={{
                    color: colors.onSurface,
                    fontFamily: "PlusJakartaSansSemiBold",
                  }}
                >
                  {translateKey(en.more.registration.title)}
                </Text>
                <Text
                  className="text-xs"
                  style={{ color: colors.onSurfaceVariant }}
                >
                  {translateKey(en.more.registration.description)}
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
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ProfileSection />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(translateKey(en.language.open))}
        onPress={openLanguageSheet}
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
            {translateKey(en.more.languageTheme.title)}
          </Text>
          <Text
            disableTranslation
            style={[styles.description, { color: colors.onSurfaceVariant }]}
          >
            {languageThemeSummary}
          </Text>
        </View>
        <ChevronRight size={18} color={colors.onSurfaceVariant} />
      </Pressable>
      {menuItems.map(({ title, description, icon: Icon, onPress }) => (
        <TouchableOpacity
          key={title}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={t(title)}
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
            <Text style={[styles.title, { color: colors.onSurface }]}>
              {title}
            </Text>
            <Text
              style={[styles.description, { color: colors.onSurfaceVariant }]}
            >
              {description}
            </Text>
          </View>
          <ArrowRight size={18} color={colors.onSurfaceVariant} />
        </TouchableOpacity>
      ))}
      <SignOutSection />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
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
