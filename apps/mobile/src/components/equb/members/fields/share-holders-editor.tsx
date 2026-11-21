import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { Plus, Trash2 } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { Button, IconButton, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  fromParts,
  remainingParts,
  sharesMessage,
  type SavingPlan,
  type ShareHolderDraft,
} from "../types";

// A shared position: this member's share plus the people saving the rest.
// The shares must add up to exactly one full saving.
export function ShareHoldersEditor({
  plan,
  onChange,
  disabled,
}: {
  plan: SavingPlan;
  onChange: (plan: SavingPlan) => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const left = remainingParts(plan);
  const message = sharesMessage(plan);
  const setHolders = (shareHolders: ShareHolderDraft[]) => onChange({ ...plan, shareHolders });

  return (
    <View style={[styles.box, { backgroundColor: colors.surfaceVariant }]}>
      <TextInput
        label="This member's share (a full saving is 1.00)"
        mode={textInputMode.OUTLINE}
        keyboardType="decimal-pad"
        value={plan.holderShare}
        disabled={disabled}
        onChangeText={(holderShare: string) => onChange({ ...plan, holderShare })}
      />
      {plan.shareHolders.map((holder, index) => (
        <View key={index} style={[styles.row, { borderColor: colors.outlineVariant }]}>
          <View style={styles.grow}>
            <TextInput
              label="Share holder name"
              mode={textInputMode.OUTLINE}
              maxLength={200}
              value={holder.name}
              disabled={disabled}
              onChangeText={(name: string) =>
                setHolders(plan.shareHolders.map((row, i) => (i === index ? { ...row, name } : row)))
              }
            />
            <TextInput
              label="Their share"
              mode={textInputMode.OUTLINE}
              keyboardType="decimal-pad"
              value={holder.share}
              disabled={disabled}
              onChangeText={(share: string) =>
                setHolders(plan.shareHolders.map((row, i) => (i === index ? { ...row, share } : row)))
              }
            />
          </View>
          {!disabled ? (
            <IconButton
              accessibilityLabel={`Remove ${holder.name || "share holder"}`}
              icon={({ size }) => <Trash2 size={size} color={colors.error} />}
              onPress={() => setHolders(plan.shareHolders.filter((_, i) => i !== index))}
            />
          ) : null}
        </View>
      ))}
      {!disabled && left > 0 ? (
        <Button
          mode="text"
          compact
          style={styles.add}
          textColor={colors.primary}
          icon={({ size }) => <Plus size={size} color={colors.primary} />}
          onPress={() => setHolders([...plan.shareHolders, { name: "", share: fromParts(left) }])}
        >
          Add share holder
        </Button>
      ) : null}
      <Text
        disableTranslation
        style={[styles.message, { color: message.ok ? colors.onSurfaceVariant : colors.error }]}
      >
        {message.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 12, padding: 10, gap: 6, marginTop: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 10,
  },
  grow: { flex: 1 },
  add: { alignSelf: "flex-start" },
  message: { fontSize: scale(11) },
});
