import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { Plus, Trash2 } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { Button, IconButton, useTheme } from "react-native-paper";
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
        style={[styles.title, { color: colors.onSurface }]}
      >
        {label}
      </Text>
      {value.length === 0 ? (
        <Text
          disableTranslation
          style={[styles.hint, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(en.edir.amountsettings.noCustomTypesYet)}
        </Text>
      ) : null}
      {value.map((item) => (
        <View
          key={item.id}
          style={[styles.card, { borderColor: colors.outlineVariant }]}
        >
          <View style={styles.grow}>
            <TextInput
              label={translateKey(en.edir.amountsettings.typeName)}
              mode={textInputMode.OUTLINE}
              maxLength={100}
              value={item.name}
              onChangeText={(name: string) => update(item.id, { name })}
            />
            <TextInput
              label={`${i18n.t(translateKey(en.common.amount))} (${i18n.t(translateKey(en.common.etb))})`}
              mode={textInputMode.OUTLINE}
              keyboardType="decimal-pad"
              value={item.amount}
              onChangeText={(amount: string) => update(item.id, { amount })}
            />
          </View>
          <IconButton
            accessibilityLabel={`${i18n.t(translateKey(en.common.remove))} ${item.name || i18n.t(translateKey(en.edir.contributions.customType))}`}
            icon={({ size }) => <Trash2 size={size} color={colors.error} />}
            onPress={() =>
              onRemove(item, () =>
                onChangeText?.(value.filter((entry) => entry.id !== item.id)),
              )
            }
          />
        </View>
      ))}
      <Button
        mode="text"
        compact
        style={styles.add}
        textColor={colors.primary}
        icon={({ size }) => <Plus size={size} color={colors.primary} />}
        onPress={() =>
          onChangeText?.([...value, { id: uuid(), name: "", amount: "" }])
        }
      >
        {i18n.t(translateKey(en.edir.amountsettings.addCustomType))}
      </Button>
      {errorMessage ? (
        <Text disableTranslation style={[styles.hint, { color: colors.error }]}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
    marginTop: 12,
  },
  title: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  hint: {
    fontSize: scale(11),
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 10,
  },
  grow: {
    flex: 1,
  },
  add: {
    alignSelf: "flex-start",
  },
});
