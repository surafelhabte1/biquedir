import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { router, type Href } from "expo-router";
import {
  BookOpen,
  Building2,
  CalendarDays,
  Gavel,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Languages,
  Settings,
  SlidersHorizontal,
  UserGroup,
  type LucideIcon,
} from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { Workspace } from "../../../../../packages/contracts/src/edir";
import { useEdirDashboard } from "./dashboard/dashboard-data";
import {
  useLanguageSheet,
  useLanguageThemeSummary,
} from "@/src/components/common/language-switcher";
import { ProfileSection } from "@/src/components/common/profile-section";
import { SignOutSection } from "@/src/components/common/sign-out-section";
import { IconTile, Pill, type Tone } from "@/src/components/ui/design-kit";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { useTenantStore } from "@/src/store/tenant.store";
import { useSubscriptionChairperson } from "@/src/components/subscription/subscription-route-access";

type QuickLink = { title: string; icon: LucideIcon; path: Href };

type MenuRow = {
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  tone?: Tone;
  onPress?: () => void;
  /** Replaces the chevron, e.g. a days-left pill or a switch. */
  trailing?: React.ReactNode;
};

const quickLinks: QuickLink[] = [
  {
    title: translateKey(en.more.members.title, "more.members.title"),
    icon: UserGroup,
    path: "/edir/members",
  },
  {
    title: translateKey(en.more.meetings.title, "more.meetings.title"),
    icon: CalendarDays,
    path: "/edir/meetings",
  },
  {
    title: translateKey(en.more.bylaw.title, "more.bylaw.title"),
    icon: BookOpen,
    path: "/edir/bylaw",
  },
];

const memberRestrictedPaths = new Set<Href>([
  "/edir/governance",
  "/edir/audit-log",
]);

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

export function EdirMore({ workspace }: { workspace: Workspace | null }) {
  const { colors } = useTheme();
  const openLanguageSheet = useLanguageSheet();
  const languageThemeSummary = useLanguageThemeSummary();
  const tenant = useTenantStore((state) => state.tenant);
  const { isChairperson } = useSubscriptionChairperson(
    tenant?.id,
    tenant?.product === "EDIR" ? "EDIR" : undefined,
    workspace?.workspaceId,
  );
  // Reuses the overview's cached dashboard for the plan's days left.
  const dashboard = useEdirDashboard(
    tenant?.id ?? "",
    workspace?.workspaceId ?? "",
    Boolean(workspace && isChairperson),
  );
  const daysLeft = dashboard.data?.subscriptionExpiry?.daysRemaining;
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const isMember = tenant?.role?.toUpperCase() === "MEMBER";

  if (isMember) return <MemberMore workspaceName={tenant?.name ?? ""} />;

  const tiles = quickLinks.filter(
    ({ path }) => !isMember || !memberRestrictedPaths.has(path),
  );

  const organization: MenuRow[] = [
    {
      title: tr(en.more.amountSettings.title),
      icon: SlidersHorizontal,
      onPress: () => router.push("/edir/amount-settings"),
    },
    ...(!isMember
      ? [
          {
            title: tr(en.more.auditLog.title),
            icon: ClipboardList,
            onPress: () => router.push("/edir/audit-log"),
          },
        ]
      : []),
  ];

  if (workspace && isChairperson) {
    organization.push({
      title: tr(en.more.subscription.title),
      icon: CreditCard,
      onPress: () =>
        router.push({
          pathname: "/subscription",
          params: { workspaceId: workspace.workspaceId },
        }),
      trailing:
        typeof daysLeft === "number" && daysLeft >= 0 && daysLeft <= 30 ? (
          <Pill
            label={tr(en.more.daysShort, { count: daysLeft })}
            tone={daysLeft <= 10 ? "warning" : "neutral"}
          />
        ) : undefined,
    });
  }

  if (workspace && !isMember) {
    organization.push({
      title: tr(en.more.registration.title),
      icon: Settings,
      onPress: () => router.push("/edir/registration-settings"),
    });
  }

  const app: MenuRow[] = [
    {
      title: tr(en.more.languageTheme.title),
      icon: Languages,
      onPress: openLanguageSheet,
      trailing: (
        <View style={styles.trailing}>
          <Text
            disableTranslation
            style={[styles.trailingText, { color: colors.onSurfaceVariant }]}
          >
            {languageThemeSummary}
          </Text>
          <ChevronRight size={18} color={colors.onSurfaceVariant} />
        </View>
      ),
    },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ProfileSection variant="member" />

      <View style={styles.tiles}>
        {tiles.map(({ title, icon, path }) => (
          // The touchable styles an inner view, so flex lives on this wrapper.
          <View key={title} style={styles.tileCell}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={tr(title)}
              onPress={() => router.push(path)}
              style={[
                styles.tile,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              <IconTile icon={icon} tone="primary" size={30} />
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.tileText, { color: colors.onSurface }]}
              >
                {tr(title)}
              </Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>

      <MenuGroup
        title={tr(en.equb.moretsx.sectionOrganization)}
        rows={organization}
      />
      <MenuGroup title={tr(en.equb.moretsx.sectionApp)} rows={app} />

      <SignOutSection outlined />
    </ScrollView>
  );
}

/** Member view: profile, organization links, preferences and sign out. */
function MemberMore({ workspaceName }: { workspaceName: string }) {
  const tenant = useTenantStore((state) => state.tenant);
  const openLanguageSheet = useLanguageSheet();
  const languageThemeSummary = useLanguageThemeSummary();

  const organization: MenuRow[] = [
    {
      title: workspaceName || tr(en.more.profile.organizationUnavailable),
      subtitle: tr(en.more.memberView.switchWorkspace),
      icon: Building2,
      onPress: () =>
        tenant?.product
          ? router.push({
              pathname: "/workspaces/[product]",
              params: { product: tenant.product, from: "more" },
            })
          : router.replace("/contexts"),
    },
    {
      title: tr(en.more.bylaw.title),
      icon: Gavel,
      onPress: () => router.push("/edir/bylaw"),
    },
    {
      title: tr(en.more.meetings.title),
      icon: CalendarDays,
      onPress: () => router.push("/edir/meetings"),
    },
    {
      title: tr(en.more.members.title),
      icon: UserGroup,
      onPress: () => router.push("/edir/members"),
    },
    {
      title: tr(en.more.amountSettings.title),
      icon: SlidersHorizontal,
      onPress: () => router.push("/edir/amount-settings"),
    },
  ];

  const preferences: MenuRow[] = [
    {
      title: tr(en.more.languageTheme.title),
      subtitle: languageThemeSummary,
      icon: Languages,
      onPress: openLanguageSheet,
    },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ProfileSection variant="profile" />
      <MenuGroup
        title={tr(en.equb.moretsx.sectionOrganization)}
        rows={organization}
        heading
        dense
      />
      <MenuGroup
        title={tr(en.more.memberView.preferences)}
        rows={preferences}
        heading
        dense
      />
      <SignOutSection outlined />
    </ScrollView>
  );
}

function MenuGroup({
  title,
  rows,
  heading = false,
  dense = false,
}: {
  title: string;
  rows: MenuRow[];
  /** Sentence-case section heading instead of the small uppercase label. */
  heading?: boolean;
  /** Tighter rows. */
  dense?: boolean;
}) {
  const { colors } = useTheme();
  if (!rows.length) return null;
  return (
    <View style={styles.group}>
      <Text
        disableTranslation
        style={
          heading
            ? [styles.groupHeading, { color: colors.onSurface }]
            : [styles.groupTitle, { color: colors.onSurfaceVariant }]
        }
      >
        {title}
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
        {rows.map((row, index) => (
          <TouchableOpacity
            key={row.title}
            accessibilityRole="button"
            accessibilityLabel={row.title}
            onPress={row.onPress}
            style={[
              styles.row,
              dense && styles.rowDense,
              {
                borderBottomColor: colors.outlineVariant,
                borderBottomWidth:
                  index === rows.length - 1 ? 0 : StyleSheet.hairlineWidth,
              },
            ]}
          >
            <IconTile
              icon={row.icon}
              tone={row.tone ?? "primary"}
              size={dense ? 32 : 36}
            />
            <View style={styles.copy}>
              <Text
                disableTranslation
                style={[styles.title, { color: colors.onSurface }]}
              >
                {row.title}
              </Text>
              {row.subtitle ? (
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
                >
                  {row.subtitle}
                </Text>
              ) : null}
            </View>
            {row.trailing ?? (
              <ChevronRight size={18} color={colors.onSurfaceVariant} />
            )}
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    padding: 16,
    paddingBottom: 24,
    gap: 16,
  },
  tiles: { flexDirection: "row", gap: 8 },
  tileCell: { flex: 1, minWidth: 0 },
  tile: {
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  tileText: { fontSize: scale(10.5), fontFamily: "PlusJakartaSansSemiBold" },
  group: { gap: 8 },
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
    paddingHorizontal: 12,
  },
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  rowDense: { minHeight: 48, paddingVertical: 9, gap: 10 },
  copy: { flex: 1, minWidth: 0, gap: 1 },
  subtitle: { fontSize: scale(11) },
  groupHeading: {
    marginLeft: 2,
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  title: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  trailing: { flexDirection: "row", alignItems: "center", gap: 4 },
  trailingText: { fontSize: scale(11.5) },
});
