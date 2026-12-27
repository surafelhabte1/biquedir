import i18n from "@/i18n";
import FlatList from "@/src/components/common/flat-list";
import { Index as Header } from "@/src/components/common/header";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import {
  getEqubRoundMemberStatus,
  getEqubRoundMemberTotals,
} from "../../../../../../packages/contracts/src/equb";
import type {
  EqubRoundGroup,
  EqubRoundMemberRow,
} from "../../../../../../packages/contracts/src/equb";
import { RefreshControl, StyleSheet, View } from "react-native";
import { useState } from "react";
import { useTheme } from "react-native-paper";
import { formatMoney, formatStatus, styles } from "../workspace-shared";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { CollectionFilters, statusOptions } from "./collection-filters";
import { Pill, toneColors, type Tone } from "@/src/components/ui/design-kit";

export function CollectionRoundDetails({
  round,
  currency,
  allowFiltering = true,
  onBack,
  onSelectMember,
  onRefresh,
}: {
  round: EqubRoundGroup;
  currency: string;
  allowFiltering?: boolean;
  onBack: () => void;
  onSelectMember: (member: EqubRoundMemberRow) => void;
  /** Pull to refresh: reloads the collection data this round comes from. */
  onRefresh?: () => Promise<unknown>;
}) {
  const theme = useTheme();
  // Solid blue initials avatars, paired with the solid green status pills.
  const warmBlue = theme.dark
    ? { bg: "#2B6CB0", fg: "#FFFFFF" }
    : { bg: "#5691E8", fg: "#FFFFFF" };
  const { colors } = theme;
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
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

  const statusCounts = round.members.reduce(
    (counts, member) => {
      const { status } = getEqubRoundMemberStatus(member);
      counts[status] = (counts[status] ?? 0) + 1;
      return counts;
    },
    {} as Record<string, number>,
  );
  const summary = statusOptions
    .filter((option) => option.value !== "ALL")
    .map((option) => ({
      ...option,
      count: statusCounts[option.value] ?? 0,
      tone: statusTones[option.value] ?? "neutral",
    }));

  return (
    <View style={componentStyles.screen}>
      <Header
        title={i18n.t(translateKey(en.equb.memberOverview.roundNumber), {
          number: round.roundNo,
        })}
        onBackPress={onBack}
      />
      <FlatList<EqubRoundMemberRow>
        data={members}
        keyExtractor={(member) => member.userId}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void onRefresh().finally(() => setRefreshing(false));
              }}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          ) : undefined
        }
        renderItem={({ item: member }) => {
          const totals = getEqubRoundMemberTotals(member);
          const status = getEqubRoundMemberStatus(member);
          const tone = statusTones[status.status] ?? "neutral";
          const name =
            member.personName || translateKey(en.equb.members.nameUnavailable);

          return (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={i18n.t(
                translateKey(en.equb.viewValueDetails),
                { value0: member.personName ?? "member" },
              )}
              onPress={() => onSelectMember(member)}
              style={[
                componentStyles.memberRow,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              <View style={componentStyles.memberHeading}>
                <View
                  style={[
                    componentStyles.avatar,
                    { backgroundColor: warmBlue.bg },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.avatarText,
                      { color: warmBlue.fg },
                    ]}
                  >
                    {initialsOf(name)}
                  </Text>
                </View>
                <View style={styles.memberDetails}>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[
                      componentStyles.memberName,
                      { color: colors.onSurface },
                    ]}
                  >
                    {name}
                  </Text>
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.memberMeta,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {i18n.t(translateKey(en.equb.collection.numberValue), {
                      value: member.positions.join(", "),
                    })}
                    {member.coMemberNames.length
                      ? ` · ${`${i18n.t(translateKey(en.equb.collection.sharedWith))} ${member.coMemberNames.join(", ")}`}`
                      : ""}
                    {member.hasPendingRequest
                      ? ` · ${i18n.t(
                          translateKey(
                            en.equb.collection.paymentAwaitingReview,
                          ),
                        )}`
                      : Number(totals.outstandingAmount) > 0 &&
                          Number(totals.paidAmount) > 0
                        ? ` · ${formatMoney(String(totals.paidAmount), member.currency || currency)} / ${formatMoney(String(totals.expectedAmount), member.currency || currency)}`
                        : ` · ${formatMoney(String(totals.expectedAmount), member.currency || currency)}`}
                  </Text>
                </View>
                <View style={componentStyles.statusColumn}>
                  <Pill label={formatStatus(status.status)} tone={tone} />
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
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
        header={
          <View style={componentStyles.listHeader}>
            <View style={componentStyles.summary}>
              {summary.map((item) => (
                <View
                  key={item.value}
                  style={[
                    componentStyles.summaryCell,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.outlineVariant,
                    },
                  ]}
                >
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[
                      componentStyles.summaryLabel,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {item.label}
                  </Text>
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.summaryValue,
                      { color: toneColors(theme, item.tone).fg },
                    ]}
                  >
                    {item.count.toLocaleString()}
                  </Text>
                </View>
              ))}
            </View>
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
          componentStyles.listContent,
          { backgroundColor: colors.background },
        ]}
      />
    </View>
  );
}

const statusTones: Record<string, Tone> = {
  PAID: "success",
  UNPAID: "danger",
  IN_REVIEW: "warning",
};

function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?"
  );
}

const componentStyles = StyleSheet.create({
  screen: { flex: 1 },
  listContent: { paddingHorizontal: 12, paddingTop: 12, gap: 6 },
  listHeader: { gap: 8, marginBottom: -6 },
  summary: {
    flexDirection: "row",
    gap: 8,
  },
  summaryCell: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 1,
  },
  summaryLabel: {
    fontSize: scale(10),
  },
  summaryValue: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
  },
  memberRow: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    overflow: "hidden",
  },
  memberHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  memberName: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  memberMeta: {
    fontSize: scale(10.5),
    lineHeight: scale(14),
  },
  statusColumn: {
    alignItems: "flex-end",
    gap: 3,
  },
  statusNote: {
    fontSize: scale(9.5),
  },
});
