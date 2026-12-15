import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { router, type Href } from "expo-router";
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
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
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/src/components/common/language-switcher";
import { ProfileSection } from "@/src/components/common/profile-section";
import { SignOutSection } from "@/src/components/common/sign-out-section";
import { ThemeSwitcher } from "@/src/components/common/theme-switcher";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { useTenantStore } from "@/src/store/tenant.store";
import { useSubscriptionChairperson } from "@/src/components/subscription/subscription-route-access";

type MoreItem = {
  title: string;
  description: string;
  icon: LucideIcon;
  path: Href;
  requiresCycle?: boolean;
};

const items: MoreItem[] = [
  {
    title: translateKey(en.more.members.title, "more.members.title"),
    description: translateKey(en.equb.moretsx.seeWhoIsTakingPartInThisCycle),
    icon: UserGroup,
    path: "/equb/members" as Href,
  },
  {
    title: translateKey(en.equb.setup2, "equb.setup2"),
    description: translateKey(
      en.equb.moretsx.configureThisCyclesAmountsScheduleAndDrawStyle,
    ),
    icon: Settings,
    path: "/equb/setup" as Href,
  },
  {
    title: translateKey(en.equb.overviewtsx.reconcileAndClose),
    description: translateKey(en.equb.moretsx.settleTheCyclesBooksAndCloseIt),
    icon: ClipboardCheck,
    path: "/equb/reconcile" as Href,
  },
  {
    title: translateKey(en.equb.moretsx.incomeAndExpenses),
    description: translateKey(
      en.equb.moretsx.reviewThisCyclesRecordedIncomeAndExpenses,
    ),
    icon: Wallet,
    path: "/equb/income-expense",
  },
  {
    title: translateKey(en.equb.bylaws, "equb.bylaws"),
    description: translateKey(
      en.equb.viewAndManageYourEqubSRulesAndTheirVersions,
    ),
    icon: BookOpen,
    path: "/equb/bylaw" as Href,
  },
  {
    title: translateKey(en.audit.auditLog, "audit.auditLog"),
    description: translateKey(en.equb.reviewImportantActivityInYourEqub),
    icon: ClipboardList,
    path: "/equb/audit-log" as Href,
  },
  {
    title: translateKey(en.equb.history, "equb.history"),
    description: translateKey(en.equb.browseThisEqubSPastCycles),
    icon: History,
    path: "/equb/history" as Href,
  },
];

const subscriptionItem: MoreItem = {
  title: translateKey(en.more.subscription.title, "more.subscription.title"),
  description: translateKey(
    en.more.subscription.description,
    "more.subscription.description",
  ),
  icon: CreditCard,
  path: "/subscription" as Href,
};

const memberItems: MoreItem[] = [
  {
    title: translateKey(en.equb.setup2, "equb.setup2"),
    description: translateKey(
      en.equb.setup.viewThisCyclesSetupAndConfiguration,
    ),
    icon: Settings,
    path: "/equb/setup" as Href,
    requiresCycle: true,
  },
  {
    title: translateKey(en.equb.bylaws, "equb.bylaws"),
    description: translateKey(en.equb.reviewThisEqubSBylawsAndVersions),
    icon: BookOpen,
    path: "/equb/bylaw" as Href,
    requiresCycle: true,
  },
  {
    title: translateKey(en.equb.history, "equb.history"),
    description: translateKey(en.equb.browseThisEqubSPastCycles),
    icon: History,
    path: "/equb/history" as Href,
  },
];

export function More({
  isMemberView = false,
  hasCycle = false,
}: {
  isMemberView?: boolean;
  hasCycle?: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const tenant = useTenantStore((state) => state.tenant);
  const { isChairperson } = useSubscriptionChairperson(
    tenant?.id,
    tenant?.product === "EQUB" ? "EQUB" : undefined,
    tenant?.workspaceId,
  );
  const visibleItems = isMemberView
    ? memberItems.filter((item) => !item.requiresCycle || hasCycle)
    : [
        ...items,
        ...(isChairperson
          ? [
              {
                ...subscriptionItem,
                title: t(subscriptionItem.title),
                description: t(subscriptionItem.description),
              },
            ]
          : []),
      ];
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ProfileSection />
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
            {translateKey(en.more.language.title)}
          </Text>
          <Text
            style={[styles.description, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.more.language.current)}
          </Text>
        </View>
        <LanguageSwitcher />
      </View>
      <ThemeSwitcher />
      {visibleItems.map(({ title, description, icon: Icon, path }) => (
        <TouchableOpacity
          key={title}
          accessibilityRole="button"
          accessibilityLabel={title}
          onPress={() => router.push(path)}
          style={[
            styles.item,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outline,
            },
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
              style={[
                styles.description,
                { color: colors.onSurfaceVariant },
              ]}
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
