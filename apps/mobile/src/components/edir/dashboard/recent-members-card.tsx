import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { router, type Href } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { EdirDashboard } from "./dashboard-data";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

const tr = (key: string, opts?: Record<string, unknown>) =>
  i18n.t(translateKey(key), opts);

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "?";

const joinedDate = (value: string) => {
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value,
  );
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        timeZone: "Africa/Addis_Ababa",
      }).format(date)
    : value;
};

/** Card header: title and description on the left, a link on the right. */
export function CardHeader({
  title,
  description,
  linkLabel,
  onLink,
}: {
  title: string;
  description?: string;
  linkLabel?: string;
  onLink?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.head}>
      <View style={styles.headCopy}>
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        {description ? (
          <Text
            disableTranslation
            style={[styles.description, { color: colors.onSurfaceVariant }]}
          >
            {description}
          </Text>
        ) : null}
      </View>
      {linkLabel && onLink ? (
        <Pressable accessibilityRole="link" hitSlop={8} onPress={onLink}>
          <Text
            disableTranslation
            style={[styles.link, { color: colors.primary }]}
          >
            {linkLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function RecentMembersCard({
  members,
}: {
  members: EdirDashboard["recentMembers"];
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <CardHeader
        title={tr(en.edir.dashboard.recentlyAddedMembers)}
        description={tr(en.edir.dashboard.latestEntriesInTheMembershipRegister)}
        linkLabel={tr(en.edir.dashboard.viewAll)}
        onLink={() => router.push("/edir/members" as Href)}
      />
      {members.length ? (
        members.map((member, index) => (
          <Pressable
            key={member.membershipId}
            accessibilityRole="button"
            accessibilityLabel={member.name}
            onPress={() =>
              router.push({
                pathname: "/edir/member/[membershipId]",
                params: { membershipId: member.membershipId },
              } as Href)
            }
            style={[
              styles.row,
              index < members.length - 1 && {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: colors.outlineVariant,
              },
            ]}
          >
            <View
              style={[
                styles.avatar,
                { backgroundColor: colors.primaryContainer },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.avatarText, { color: colors.primary }]}
              >
                {initials(member.name)}
              </Text>
            </View>
            <View style={styles.copy}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.name, { color: colors.onSurface }]}
              >
                {member.name}
              </Text>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.sub, { color: colors.onSurfaceVariant }]}
              >
                {tr(en.edir.dashboard.memberJoined, {
                  number: member.memberNumber,
                  date: joinedDate(member.joinedAt),
                })}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.onSurfaceVariant} />
          </Pressable>
        ))
      ) : (
        <Text
          disableTranslation
          style={[styles.sub, { color: colors.onSurfaceVariant }]}
        >
          {tr(en.edir.dashboard.membersWillAppearHereAfterRegistration)}
        </Text>
      )}
    </View>
  );
}

export const cardStyles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  copy: { flex: 1, minWidth: 0, gap: 1 },
  name: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  sub: { fontSize: scale(10.5) },
});

const styles = StyleSheet.create({
  ...cardStyles,
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 4,
  },
  headCopy: { flex: 1, gap: 2 },
  title: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  description: { fontSize: scale(10.5), lineHeight: scale(15) },
  link: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
});
