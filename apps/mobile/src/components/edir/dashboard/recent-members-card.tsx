import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { router, type Href } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { DashboardCard, DashboardEmpty } from "./dashboard-card";
import type { EdirDashboard } from "./dashboard-data";
import { formatDate, roleLabel } from "./format";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export function RecentMembersCard({
  members,
}: {
  members: EdirDashboard["recentMembers"];
}) {
  const { colors } = useTheme();
  return (
    <DashboardCard
      title={translateKey(en.edir.dashboard.recentlyAddedMembers)}
      compact
      description={translateKey(
        en.edir.dashboard.latestEntriesInTheMembershipRegister,
      )}
      linkLabel={translateKey(en.edir.dashboard.viewAll)}
      onLinkPress={() => router.push("/edir/members" as Href)}
    >
      {members.length ? (
        members.map((member) => (
          <TouchableOpacity
            key={member.membershipId}
            accessibilityRole="button"
            accessibilityLabel={i18n.t(translateKey(en.edir.viewValue), {
              value0: member.name,
            })}
            onPress={() =>
              router.push({
                pathname: "/edir/member/[membershipId]",
                params: { membershipId: member.membershipId },
              } as Href)
            }
            style={[styles.row, { borderColor: colors.outlineVariant }]}
          >
            <View style={styles.copy}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.title, { color: colors.onSurface }]}
              >
                {member.name}
              </Text>
              <Text
                disableTranslation
                style={[styles.detail, { color: colors.onSurfaceVariant }]}
              >
                #{member.memberNumber} · {roleLabel(member.role)}
              </Text>
            </View>
            <Text
              disableTranslation
              style={[styles.detail, { color: colors.onSurfaceVariant }]}
            >
              {formatDate(member.joinedAt)}
            </Text>
          </TouchableOpacity>
        ))
      ) : (
        <DashboardEmpty
          title={translateKey(en.edir.dashboard.noMembersRecorded)}
          message={translateKey(
            en.edir.dashboard.membersWillAppearHereAfterRegistration,
          )}
        />
      )}
    </DashboardCard>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
  },
  copy: { flex: 1, gap: 1 },
  title: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
  detail: { fontSize: scale(10) },
});
