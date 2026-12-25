import { Text } from "@/src/components/ui/text";
import { Chips, SearchField } from "@/src/components/ui/design-kit";
import { StyleSheet, View } from "react-native";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SlidersHorizontal } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { scale } from "react-native-size-matters";
export const statusOptions = [
  {
    value: "ALL",
    label: translateKey(en.equb.collection.allStatuses),
  },
  {
    value: "PAID",
    label: translateKey(en.edir.contributions.paid3),
  },
  {
    value: "UNPAID",
    label: translateKey(en.common.unpaid, "common.unpaid"),
  },
  {
    value: "IN_REVIEW",
    label: translateKey(en.equb.collection.inReview),
  },
];

export function CollectionFilters({
  search,
  statusFilter,
  onSearchChange,
  onStatusFilterChange,
}: {
  search: string;
  statusFilter: string;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: string) => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [showFilters, setShowFilters] = useState(statusFilter !== "ALL");
  const statusActive = statusFilter !== "ALL";
  const activeFilterCount =
    Number(Boolean(search.trim())) + Number(statusFilter !== "ALL");

  return (
    <View style={componentStyles.container}>
      <View style={componentStyles.searchRow}>
        <SearchField
          value={search}
          onChangeText={onSearchChange}
          placeholder={translateKey(
            en.equb.collection.searchMembersOrPositions,
          )}
          style={componentStyles.search}
        />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t(translateKey(en.equb.collection.filters))}
          accessibilityState={{ expanded: showFilters }}
          onPress={() => setShowFilters((visible) => !visible)}
          style={[
            componentStyles.filterButton,
            {
              backgroundColor: showFilters
                ? colors.secondaryContainer
                : colors.surface,
              borderColor: showFilters ? colors.primary : colors.outlineVariant,
            },
          ]}
        >
          <SlidersHorizontal size={20} color={colors.onSurface} />
          {statusActive ? (
            <View
              style={[
                componentStyles.badge,
                {
                  backgroundColor: colors.primary,
                  borderColor: colors.surface,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[componentStyles.badgeText, { color: colors.onPrimary }]}
              >
                1
              </Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </View>
      {showFilters ? (
        <View style={componentStyles.chipRow}>
          <View style={componentStyles.chips}>
            <Chips
              options={statusOptions}
              value={statusFilter}
              onChange={onStatusFilterChange}
            />
          </View>
          {activeFilterCount ? (
            <TouchableOpacity
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => {
                onSearchChange("");
                onStatusFilterChange("ALL");
              }}
            >
              <Text
                disableTranslation
                style={[componentStyles.clear, { color: colors.primary }]}
              >
                {translateKey(en.equb.collection.clearFilters)}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const componentStyles = StyleSheet.create({
  container: {
    gap: 10,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  search: {
    flex: 1,
  },
  filterButton: {
    width: 46,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText: {
    fontSize: 10,
    fontFamily: "PlusJakartaSansBold",
  },
  chipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  chips: {
    flex: 1,
    minWidth: 0,
  },
  clear: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
