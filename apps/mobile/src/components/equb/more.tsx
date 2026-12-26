import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { router, type Href } from "expo-router";
import {
  BookOpen,
  ChevronRight,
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
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import {
  useLanguageSheet,
  useLanguageThemeSummary,
} from "@/src/components/common/language-switcher";
import { ProfileSection } from "@/src/components/common/profile-section";
import { SignOutSection } from "@/src/components/common/sign-out-section";
import { IconTile, type Tone } from "@/src/components/ui/design-kit";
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
  /** Icon colour on the menu row. */
  tone?: Tone;
  /** Show the description under the title on the menu row. */
  showDescription?: boolean;
};

const items: MoreItem[] = [
  {
    title: translateKey(en.more.members.title, "more.members.title"),
    description: translateKey(en.equb.moretsx.seeWhoIsTakingPartInThisCycle),
    icon: UserGroup,
    path: "/equb/members" as Href,
    tone: "primary",
  },
  {
    title: translateKey(en.equb.setup2, "equb.setup2"),
    description: translateKey(
      en.equb.moretsx.configureThisCyclesAmountsScheduleAndDrawStyle,
    ),
    icon: Settings,
    path: "/equb/setup" as Href,
    tone: "neutral",
  },
  {
    title: translateKey(en.equb.overviewtsx.reconcileAndClose),
    description: translateKey(en.equb.moretsx.settleTheCyclesBooksAndCloseIt),
    icon: ClipboardCheck,
    path: "/equb/reconcile" as Href,
    tone: "success",
  },
  {
    title: translateKey(en.equb.moretsx.incomeAndExpenses),
    description: translateKey(
      en.equb.moretsx.reviewThisCyclesRecordedIncomeAndExpenses,
    ),
    icon: Wallet,
    path: "/equb/income-expense",
    tone: "warning",
  },
  {
    title: translateKey(en.equb.bylaws, "equb.bylaws"),
    description: translateKey(
      en.equb.viewAndManageYourEqubSRulesAndTheirVersions,
    ),
    icon: BookOpen,
    path: "/equb/bylaw" as Href,
    tone: "primary",
  },
  {
    title: translateKey(en.audit.auditLog, "audit.auditLog"),
    description: translateKey(en.equb.reviewImportantActivityInYourEqub),
    icon: ClipboardList,
    path: "/equb/audit-log" as Href,
    showDescription: true,
    tone: "neutral",
  },
  {
    title: translateKey(en.equb.history, "equb.history"),
    description: translateKey(en.equb.browseThisEqubSPastCycles),
    icon: History,
    path: "/equb/history" as Href,
    showDescription: true,
    tone: "neutral",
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
  tone: "warning",
};

const memberItems: MoreItem[] = [
  {
    title: translateKey(en.more.members.title, "more.members.title"),
    description: translateKey(en.equb.moretsx.seeWhoIsTakingPartInThisCycle),
    icon: UserGroup,
    path: "/equb/members" as Href,
    tone: "primary",
    requiresCycle: true,
  },
  {
    title: translateKey(en.equb.setup2, "equb.setup2"),
    description: translateKey(
      en.equb.setup.viewThisCyclesSetupAndConfiguration,
    ),
    icon: Settings,
    path: "/equb/setup" as Href,
    tone: "neutral",
    requiresCycle: true,
  },
  {
    title: translateKey(en.equb.bylaws, "equb.bylaws"),
    description: translateKey(en.equb.reviewThisEqubSBylawsAndVersions),
    icon: BookOpen,
    path: "/equb/bylaw" as Href,
    tone: "primary",
    requiresCycle: true,
  },
  {
    title: translateKey(en.equb.history, "equb.history"),
    description: translateKey(en.equb.browseThisEqubSPastCycles),
    icon: History,
    path: "/equb/history" as Href,
    showDescription: true,
    tone: "neutral",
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
  const openLanguageSheet = useLanguageSheet();
  const languageThemeSummary = useLanguageThemeSummary();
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
  // The first five admin items are about the running cycle; the rest
  // (audit log, history, subscription) are organization-wide.
  const groups = isMemberView
    ? [
        {
          title: translateKey(en.equb.moretsx.sectionThisEqub),
          items: visibleItems,
        },
      ]
    : [
        {
          title: translateKey(en.equb.moretsx.sectionThisCycle),
          items: visibleItems.slice(0, 5),
        },
        {
          title: translateKey(en.equb.moretsx.sectionOrganization),
          items: visibleItems.slice(5),
        },
      ];
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ProfileSection variant="member" />
      {groups
        .filter((group) => group.items.length)
        .map((group) => (
          <View key={group.title} style={styles.group}>
            <Text
              disableTranslation
              style={[styles.groupTitle, { color: colors.onSurfaceVariant }]}
            >
              {group.title}
            </Text>
            <View
              style={[
                styles.groupCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              {group.items.map(
                (
                  { title, description, icon, path, tone, showDescription },
                  index,
                ) => (
                  <TouchableOpacity
                    key={title}
                    accessibilityRole="button"
                    accessibilityLabel={title}
                    accessibilityHint={description}
                    onPress={() => router.push(path)}
                    style={[
                      styles.row,
                      {
                        borderBottomColor: colors.outlineVariant,
                        borderBottomWidth:
                          index === group.items.length - 1
                            ? 0
                            : StyleSheet.hairlineWidth,
                      },
                    ]}
                  >
                    <IconTile icon={icon} tone={tone ?? "primary"} size={40} />
                    <View style={styles.copy}>
                      <Text
                        disableTranslation
                        style={[styles.title, { color: colors.onSurface }]}
                      >
                        {title}
                      </Text>
                      {showDescription ? (
                        <Text
                          disableTranslation
                          numberOfLines={2}
                          style={[
                            styles.description,
                            { color: colors.onSurfaceVariant },
                          ]}
                        >
                          {description}
                        </Text>
                      ) : null}
                    </View>
                    <ChevronRight size={18} color={colors.onSurfaceVariant} />
                  </TouchableOpacity>
                ),
              )}
            </View>
          </View>
        ))}
      <View style={styles.group}>
        <Text
          disableTranslation
          style={[styles.groupTitle, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(en.equb.moretsx.sectionApp)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(translateKey(en.language.open))}
          onPress={openLanguageSheet}
          style={[
            styles.item,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <IconTile icon={Globe} tone="primary" size={40} />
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
      </View>
      <SignOutSection outlined />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    padding: 16,
    paddingBottom: 24,
    gap: 16,
  },
  group: {
    gap: 8,
  },
  groupTitle: {
    marginLeft: 4,
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  groupCard: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
  },
  row: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
  },
  item: {
    minHeight: 68,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  copy: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  description: {
    fontSize: scale(10.5),
    lineHeight: scale(15),
  },
});
