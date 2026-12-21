import i18n from "@/i18n";
import FlatList from "@/src/components/common/flat-list";
import { Index as Header } from "@/src/components/common/header";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { ChevronRight } from "lucide-react-native";
import {
  getEqubRoundMemberStatus,
  getEqubRoundMemberTotals,
} from "../../../../../../packages/contracts/src/equb";
import type {
  EqubRoundGroup,
  EqubRoundMemberRow,
} from "../../../../../../packages/contracts/src/equb";
import { StyleSheet, View } from "react-native";
import { useState } from "react";
import { useTheme } from "react-native-paper";
import { StatusIndicator } from "../../common/status";
import {
  formatMoney,
  formatStatus,
  InfoRow,
  styles,
} from "../workspace-shared";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { CollectionFilters } from "./collection-filters";

export function CollectionRoundDetails({
  round,
  currency,
  allowFiltering = true,
  onBack,
  onSelectMember,
}: {
  round: EqubRoundGroup;
  currency: string;
  allowFiltering?: boolean;
  onBack: () => void;
  onSelectMember: (member: EqubRoundMemberRow) => void;
}) {
  const { colors } = useTheme();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const collectingNow = round.isCurrent && Number(round.outstandingAmount) > 0;
  const paidPercent =
    round.memberCount > 0
      ? Math.min(100, (round.settledCount / round.memberCount) * 100)
      : 0;
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const members = round.members.filter((member) => {
    if (
      statusFilter !== "ALL" &&
      getEqubRoundMemberStatus(member).status !== statusFilter
    ) {
      return false;
    }
    if (!normalizedSearch) return true;
    const searchableText = [
      member.personName,
      ...member.positions.map(String),
      ...member.coMemberNames,
    ]
      .join(" ")
      .toLocaleLowerCase();
    return searchableText.includes(normalizedSearch);
  });

  return (
    <View style={componentStyles.screen}>
      <Header title={round.label} onBackPress={onBack} />
      <FlatList<EqubRoundMemberRow>
        data={members}
        keyExtractor={(member) => member.userId}
        renderItem={({ item: member }) => {
          const totals = getEqubRoundMemberTotals(member);
          const status = getEqubRoundMemberStatus(member);
          const amounts = [
            ["Expected", totals.expectedAmount],
            ["Paid", totals.paidAmount],
            ["Remaining", totals.outstandingAmount],
          ] as const;

          return (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={i18n.t(
                translateKey(en.equb.viewValueDetails),
                { value0: member.personName ?? "member" },
              )}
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
                    {member.personName ||
                      translateKey(en.equb.members.nameUnavailable)}
                  </Text>
                  <Text
                    disableTranslation
                    style={[styles.body, { color: colors.onSurfaceVariant }]}
                  >
                    {i18n.t(translateKey(en.equb.positionValueValue), {
                      value0: member.positions.length === 1 ? "" : "s",
                      value1: member.positions.join(", "),
                    })}
                    {member.coMemberNames.length
                      ? ` · ${i18n.t(
                          translateKey(en.equb.collection.sharedWith),
                          {
                            value0: member.coMemberNames.join(", "),
                          },
                        )}`
                      : ""}
                    {member.hasPendingRequest
                      ? ` ${translateKey(
                          en.equb.collection.paymentAwaitingReview,
                        )}`
                      : ""}
                  </Text>
                </View>
                <StatusIndicator status={formatStatus(status.status)} />
                <ChevronRight size={16} color={colors.onSurfaceVariant} />
              </View>
              {status.note ? (
                <Text
                  disableTranslation
                  style={[
                    componentStyles.statusNote,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {formatStatus(status.note)}
                </Text>
              ) : null}
              <View
                style={[
                  componentStyles.amountGrid,
                  { borderTopColor: colors.outlineVariant },
                ]}
              >
                {amounts.map(([label, amount]) => (
                  <View key={label} style={componentStyles.amountCell}>
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.amountLabel,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {label}
                    </Text>
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.amountValue,
                        { color: colors.onSurface },
                      ]}
                    >
                      {formatMoney(String(amount), member.currency || currency)}
                    </Text>
                  </View>
                ))}
              </View>
            </TouchableOpacity>
          );
        }}
        header={
          <View style={componentStyles.listHeader}>
            {allowFiltering ? (
              <CollectionFilters
                search={search}
                statusFilter={statusFilter}
                onSearchChange={setSearch}
                onStatusFilterChange={setStatusFilter}
              />
            ) : null}
          </View>
        }
        emptyDataTitle={translateKey(
          round.members.length > 0
            ? en.equb.collection.noMembersMatchTheseFilters
            : en.equb.collection.noMembersAreAssignedToThisRound,
        )}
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
  listHeader: { gap: 12 },
  summaryHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  currentBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  currentBadgeText: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  progressTrack: {
    height: scale(6),
    borderRadius: scale(999),
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: scale(999),
  },
  memberHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  statusNote: {
    marginTop: -4,
    fontSize: scale(10),
    lineHeight: scale(14),
  },
  amountGrid: {
    flexDirection: "row",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 8,
  },
  amountCell: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  amountLabel: {
    fontSize: scale(9),
    lineHeight: scale(13),
  },
  amountValue: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
