import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { StaticSelect } from "@/src/components/common/static-select";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { ChevronDown, ChevronUp, SlidersHorizontal } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { scale } from "react-native-size-matters";
const statusOptions = [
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
  const [expanded, setExpanded] = useState(false);
  const activeFilterCount =
    Number(Boolean(search.trim())) + Number(statusFilter !== "ALL");

  return (
    <View
      style={[
        componentStyles.container,
        {
          borderColor: colors.outlineVariant,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((current) => !current)}
        style={componentStyles.header}
      >
        <SlidersHorizontal size={18} color={colors.primary} />
        <View style={componentStyles.headerText}>
          <Text
            disableTranslation
            style={[componentStyles.title, { color: colors.onSurface }]}
          >
            {translateKey(en.equb.collection.filters)}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[
              componentStyles.subtitle,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {activeFilterCount
              ? i18n.t(translateKey(en.equb.collection.activeFiltersCount), {
                  count: activeFilterCount,
                })
              : translateKey(en.equb.collection.searchAndStatusFilters)}
          </Text>
        </View>
        {expanded ? (
          <ChevronUp size={18} color={colors.onSurfaceVariant} />
        ) : (
          <ChevronDown size={18} color={colors.onSurfaceVariant} />
        )}
      </TouchableOpacity>
      {expanded ? (
        <View
          style={[
            componentStyles.content,
            { borderTopColor: colors.outlineVariant },
          ]}
        >
          <TextInput
            label={translateKey(en.equb.collection.searchMembersOrPositions)}
            mode={textInputMode.OUTLINE}
            value={search}
            onChangeText={onSearchChange}
          />
          <StaticSelect
            label={translateKey(en.equb.collection.filterByPaymentStatus)}
            placeholder={translateKey(en.equb.collection.allStatuses)}
            value={statusFilter}
            onChangeText={onStatusFilterChange}
            options={statusOptions}
          />
          {activeFilterCount ? (
            <Button
              title={translateKey(en.equb.collection.clearFilters)}
              onPress={() => {
                onSearchChange("");
                onStatusFilterChange("ALL");
              }}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
              style={componentStyles.clearButton}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const componentStyles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  header: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansMedium",
  },
  subtitle: {
    fontSize: scale(11),
  },
  content: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: scale(10),
    gap: 8,
  },
  clearButton: {
    marginBottom: 0,
  },
});
