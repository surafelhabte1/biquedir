import FlatList from "@/src/components/common/flat-list";
import { Index as Header } from "@/src/components/common/header";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import type {
  EqubRoundGroup,
  EqubRoundMemberRow,
} from "../../../../../../packages/contracts/src/equb";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { formatMoney, formatStatus, styles } from "../workspace-shared";
import { scale } from "react-native-size-matters";
import { StatusIndicator } from "../../common/status";

export function CollectionRoundDetails({
  round,
  currency,
  onBack,
  onSelectMember,
}: {
  round: EqubRoundGroup;
  currency: string;
  onBack: () => void;
  onSelectMember: (member: EqubRoundMemberRow) => void;
}) {
  const { colors } = useTheme();

  return (
    <View style={componentStyles.screen}>
      <Header title={round.label} onBackPress={onBack} />
      <FlatList<EqubRoundMemberRow>
        data={round.members}
        keyExtractor={(member) => member.userId}
        renderItem={({ item: member }) => (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`View ${member.personName ?? "member"} details`}
            onPress={() => onSelectMember(member)}
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outline,
              },
            ]}
          >
            <View style={componentStyles.memberHeading}>
              <View style={styles.memberDetails}>
                <Text
                  disableTranslation
                  style={[styles.cardTitle, { color: colors.onSurface }]}
                >
                  {member.personName || "Name unavailable"}
                </Text>
                <Text
                  disableTranslation
                  style={[styles.body, { color: colors.onSurfaceVariant }]}
                >
                  Position{member.positions.length === 1 ? "" : "s"}{" "}
                  {member.positions.join(", ")}
                  {member.hasPendingRequest ? " · Payment awaiting review" : ""}
                </Text>
              </View>
              <StatusIndicator status={formatStatus(member.status)} />
            </View>
          </TouchableOpacity>
        )}
        header={
          <View
            style={[
              componentStyles.header,
              {
                backgroundColor: colors.primaryContainer,
                padding: 16,
                borderRadius: 12,
                position: "sticky",
              },
            ]}
            className="flex-row justify-between items-center"
          >
            <Text
              disableTranslation
              style={[styles.body, { color: colors.onSurfaceVariant }]}
            >
              {round.members.length} members assigned · {round.settledCount}{" "}
              paid
            </Text>
            {round?.outstandingAmount && (
              <View
                style={{
                  gap: 0,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  disableTranslation
                  style={[
                    styles.body,
                    {
                      color: colors.onSurfaceVariant,
                      fontSize: scale(11),
                      lineHeight: scale(15),
                    },
                  ]}
                >
                  {formatMoney(round.outstandingAmount, "ETB")}
                </Text>
                <Text
                  style={[
                    styles.body,
                    {
                      color: colors.onSurfaceVariant,
                      fontSize: scale(11),
                      lineHeight: scale(15),
                    },
                  ]}
                >
                  outstanding
                </Text>
              </View>
            )}
          </View>
        }
        emptyDataTitle="No members are assigned to this round."
        alternateRowStyle={false}
        contentContainerStyle={[
          styles.content,
          { backgroundColor: colors.background },
        ]}
      />
    </View>
  );
}

const componentStyles = StyleSheet.create({
  screen: { flex: 1 },
  header: { marginBottom: 0 },
  memberHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  amounts: {
    gap: 4,
    marginTop: 10,
  },
});
