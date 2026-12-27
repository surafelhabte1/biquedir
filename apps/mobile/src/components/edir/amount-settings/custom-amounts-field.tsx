import { Text } from "@/src/components/ui/text";
import { CircleMinus, Plus } from "lucide-react-native";
import {
  Pressable,
  StyleSheet,
  TextInput as RNTextInput,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { uuid, type CustomAmount } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

// FormWrapper field element: an editable list of custom (name, amount) types.
// Removing an item is delegated to `onRemove`, so the parent can confirm and
// delete already-saved types on the server.
export function CustomAmountsField({
  label,
  value = [],
  onChangeText,
  onRemove,
  errorMessage,
}: {
  label: string;
  value?: CustomAmount[];
  onChangeText?: (value: CustomAmount[]) => void;
  onRemove: (item: CustomAmount, remove: () => void) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const update = (id: string, patch: Partial<CustomAmount>) =>
    onChangeText?.(
      value.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );

  return (
    <View style={styles.section}>
      <Text
        disableTranslation
        style={[styles.title, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        {value.length === 0 ? (
          <Text
            disableTranslation
            style={[styles.empty, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(translateKey(en.edir.amountsettings.noCustomTypesYet))}
          </Text>
        ) : null}
        {value.map((item, index) => (
          <View
            key={item.id}
            style={[
              styles.row,
              index > 0 && {
                borderTopWidth: 1,
                borderTopColor: colors.outlineVariant,
                borderStyle: "dashed",
              },
            ]}
          >
            <RNTextInput
              value={item.name}
              onChangeText={(name) => update(item.id, { name })}
              maxLength={100}
              placeholder={i18n.t(
                translateKey(en.edir.amountsettings.typeName),
              )}
              placeholderTextColor={colors.onSurfaceVariant}
              style={[
                styles.nameInput,
                {
                  color: colors.onSurface,
                  borderColor: colors.outlineVariant,
                  backgroundColor: colors.background,
                },
              ]}
            />
            <View
              style={[
                styles.amountBox,
                {
                  borderColor: colors.outlineVariant,
                  backgroundColor: colors.background,
                },
              ]}
            >
              <RNTextInput
                value={item.amount}
                onChangeText={(amount) => update(item.id, { amount })}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={colors.onSurfaceVariant}
                accessibilityLabel={`${item.name || i18n.t(translateKey(en.edir.contributions.customType))} (ETB)`}
                style={[styles.amountInput, { color: colors.onSurface }]}
              />
              <Text
                disableTranslation
                style={[styles.unit, { color: colors.onSurfaceVariant }]}
              >
                ETB
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${i18n.t(translateKey(en.common.remove))} ${item.name || i18n.t(translateKey(en.edir.contributions.customType))}`}
              hitSlop={8}
              onPress={() =>
                onRemove(item, () =>
                  onChangeText?.(value.filter((entry) => entry.id !== item.id)),
                )
              }
            >
              <CircleMinus size={20} color={colors.error} />
            </Pressable>
          </View>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          onChangeText?.([...value, { id: uuid(), name: "", amount: "" }])
        }
        style={[styles.add, { borderColor: colors.primary }]}
      >
        <Plus size={16} color={colors.primary} />
        <Text
          disableTranslation
          style={[styles.addText, { color: colors.primary }]}
        >
          {i18n.t(translateKey(en.edir.amountsettings.addCustomType))}
        </Text>
      </Pressable>
      {errorMessage ? (
        <Text disableTranslation style={[styles.hint, { color: colors.error }]}>
          {i18n.t(errorMessage)}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 6 },
  title: {
    marginLeft: 4,
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  card: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12 },
  empty: { fontSize: scale(11.5), paddingVertical: 14, textAlign: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
  },
  nameInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 0,
    fontSize: scale(12.5),
  },
  amountBox: {
    width: 110,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  amountInput: {
    flex: 1,
    paddingVertical: 0,
    textAlign: "right",
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  unit: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
  add: {
    minHeight: 44,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  addText: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  hint: { fontSize: scale(11) },
});
