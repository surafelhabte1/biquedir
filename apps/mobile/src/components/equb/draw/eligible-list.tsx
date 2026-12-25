import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { IconTile, Pill, SearchField } from "@/src/components/ui/design-kit";
import { ChevronRight, Trophy, Users, X } from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { ActivityIndicator, IconButton, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { holders, type EligiblePosition } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type EligibleListProps = {
  entries: EligiblePosition[];
  highlightedId?: string;
  loading: boolean;
  emptyMessage: string;
};

// The positions in the draw, filtered by the search text. The drawn winner is
// highlighted for the officer.
function EligibleRows({
  entries,
  highlightedId,
  loading,
  emptyMessage,
  filter,
}: EligibleListProps & { filter: string }) {
  const { colors } = useTheme();
  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (p) =>
        holders(p).toLowerCase().includes(q) ||
        String(p.positionNumber).includes(q),
    );
  }, [entries, filter]);

  if (loading && entries.length === 0) {
    return <ActivityIndicator style={styles.loading} />;
  }
  if (filtered.length === 0) {
    return (
      <Text
        disableTranslation
        style={[styles.empty, { color: colors.onSurfaceVariant }]}
      >
        {entries.length === 0
          ? emptyMessage
          : translateKey(en.equb.draw.noMatchForYourSearch)}
      </Text>
    );
  }
  return (
    <>
      {filtered.map((p, index) => {
        const winner = p.cycleParticipationId === highlightedId;
        return (
          <View
            key={p.cycleParticipationId}
            style={[
              styles.entry,
              {
                borderBottomColor: colors.outlineVariant,
                borderBottomWidth:
                  index === filtered.length - 1 ? 0 : StyleSheet.hairlineWidth,
              },
              winner
                ? [
                    styles.entryWinner,
                    { backgroundColor: colors.primaryContainer },
                  ]
                : undefined,
            ]}
          >
            <View
              style={[
                styles.position,
                {
                  backgroundColor: winner
                    ? colors.primary
                    : colors.primaryContainer,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  styles.positionText,
                  { color: winner ? colors.onPrimary : colors.primary },
                ]}
              >
                #{p.positionNumber}
              </Text>
            </View>
            <View style={styles.entryText}>
              <Text
                disableTranslation
                numberOfLines={2}
                style={[styles.name, { color: colors.onSurface }]}
              >
                {holders(p)}
              </Text>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.meta, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(
                  p.coMemberNames.length
                    ? en.equb.draw.sharedPositionSavingPaid
                    : en.equb.draw.onePositionSavingPaid,
                )}
              </Text>
            </View>
            {winner ? <Trophy size={18} color={colors.primary} /> : null}
          </View>
        );
      })}
    </>
  );
}

// A compact card beside the round picker; the full list opens in a modal.
export function EligibleList(props: EligibleListProps) {
  const { entries, loading } = props;
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const title = translateKey(en.equb.draw.membersInDraw);
  const count = i18n.t(translateKey(en.equb.draw.valueEligible), {
    value0: entries.length.toLocaleString(),
  });

  const close = () => {
    setOpen(false);
    setFilter("");
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={i18n.t(title)}
        onPress={() => setOpen(true)}
        style={[
          styles.trigger,
          {
            borderColor: colors.outlineVariant,
            backgroundColor: colors.surface,
          },
        ]}
      >
        <IconTile icon={Users} size={scale(26)} />
        <View style={styles.triggerText}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.triggerLabel, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.equb.draw.members)}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.triggerValue, { color: colors.onSurface }]}
          >
            {loading && entries.length === 0 ? "…" : count}
          </Text>
        </View>
        <ChevronRight size={15} color={colors.onSurfaceVariant} />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={close}
      >
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel={i18n.t(translateKey(en.common.close))}
            onPress={close}
          />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={styles.sheetHeader}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.title, { color: colors.onSurface }]}
              >
                {title}
              </Text>
              {entries.length ? <Pill label={count} /> : null}
              <IconButton
                accessibilityLabel={i18n.t(translateKey(en.common.close))}
                icon={({ size, color }) => <X size={size} color={color} />}
                size={20}
                onPress={close}
                style={styles.closeButton}
              />
            </View>
            <SearchField
              value={filter}
              onChangeText={setFilter}
              placeholder={translateKey(en.equb.draw.searchPositions)}
              style={styles.search}
            />
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <EligibleRows {...props} filter={filter} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  triggerText: { flex: 1, minWidth: 0 },
  triggerLabel: {
    fontSize: scale(9),
    fontFamily: "PlusJakartaSansMedium",
  },
  triggerValue: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansBold",
  },
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(4, 8, 18, 0.45)",
  },
  sheet: {
    maxHeight: "82%",
    minHeight: "50%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 12,
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 20,
    paddingRight: 12,
    minHeight: 48,
    marginBottom: 4,
  },
  title: {
    flex: 1,
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  closeButton: { margin: 0 },
  search: {
    flex: 0,
    marginHorizontal: 20,
    marginBottom: 8,
  },
  list: { flexGrow: 0 },
  listContent: { paddingHorizontal: 20, paddingBottom: 8 },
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
    paddingVertical: 10,
  },
  entryWinner: {
    marginHorizontal: -20,
    paddingHorizontal: 20,
  },
  position: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  positionText: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansBold",
  },
  entryText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  name: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  meta: {
    fontSize: scale(10.5),
  },
});
