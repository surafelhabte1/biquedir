import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { ChevronDown, ChevronUp, Users } from "lucide-react-native";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { holders, type EligiblePosition } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

// Positions in the draw. The drawn winner is highlighted for the officer.
export function EligibleList({
  entries,
  highlightedId,
  loading,
  emptyMessage,
}: {
  entries: EligiblePosition[];
  highlightedId?: string;
  loading: boolean;
  emptyMessage: string;
}) {
  const { colors } = useTheme();
  const [filter, setFilter] = useState("");
  const [expanded, setExpanded] = useState(true);
  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (p) => holders(p).toLowerCase().includes(q) || String(p.positionNumber).includes(q),
    );
  }, [entries, filter]);

  return (
    <View
      style={[
        styles.accordion,
        {
          borderColor: colors.outlineVariant,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={translateKey(en.equb.draw.membersInDraw)}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((current) => !current)}
        style={styles.header}
      >
        <Users size={18} color={colors.primary} />
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.draw.membersInDraw)}
        </Text>
        {expanded ? (
          <ChevronUp size={18} color={colors.onSurfaceVariant} />
        ) : (
          <ChevronDown size={18} color={colors.onSurfaceVariant} />
        )}
      </TouchableOpacity>
      {expanded ? (
        <View
          style={[
            styles.content,
            { borderTopColor: colors.outlineVariant },
          ]}
        >
          {entries.length > 20 ? (
            <TextInput
              label={translateKey(en.equb.draw.searchPositions)}
              mode={textInputMode.OUTLINE}
              value={filter}
              onChangeText={setFilter}
            />
          ) : null}
          {loading && entries.length === 0 ? (
            <ActivityIndicator style={styles.loading} />
          ) : filtered.length === 0 ? (
            <Text
              disableTranslation
              style={[styles.empty, { color: colors.onSurfaceVariant }]}
            >
              {entries.length === 0
                ? emptyMessage
                : translateKey(en.equb.draw.noMatchForYourSearch)}
            </Text>
          ) : (
            filtered.map((p) => {
              const winner = p.cycleParticipationId === highlightedId;
              return (
                <View
                  key={p.cycleParticipationId}
                  style={[
                    styles.entry,
                    {
                      borderColor: winner
                        ? colors.primary
                        : colors.outlineVariant,
                      backgroundColor: winner
                        ? colors.primaryContainer
                        : colors.surface,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.position,
                      { backgroundColor: colors.secondaryContainer },
                    ]}
                  >
                    <Text
                      disableTranslation
                      style={[
                        styles.positionText,
                        { color: colors.primary },
                      ]}
                    >
                      {p.positionNumber}
                    </Text>
                  </View>
                  <Text
                    disableTranslation
                    numberOfLines={2}
                    style={[styles.name, { color: colors.onSurface }]}
                  >
                    {holders(p)}
                  </Text>
                </View>
              );
            })
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  accordion: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  header: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  title: {
    flex: 1,
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansMedium",
  },
  content: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 8,
  },
  loading: { marginVertical: 16 },
  empty: {
    textAlign: "center",
    fontSize: scale(12),
    paddingVertical: 20,
    paddingHorizontal: 12,
  },
  entry: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  position: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  positionText: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  name: {
    flex: 1,
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
