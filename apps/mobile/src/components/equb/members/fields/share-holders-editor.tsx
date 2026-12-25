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
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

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
  const setHolders = (shareHolders: ShareHolderDraft[]) =>
    onChange({ ...plan, shareHolders });

  return (
    <View
      style={[
        styles.box,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.headRow}>
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {i18n.t(translateKey(en.equb.members.shareHolders))}
        </Text>
        <Text
          disableTranslation
          style={[styles.shareText, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(translateKey(en.equb.members.thisMembersShareLabel))}{" "}
          <Text
            disableTranslation
            style={[styles.shareValue, { color: colors.onSurface }]}
          >
            {Number(plan.holderShare || 0).toFixed(2)}
          </Text>
        </Text>
      </View>
      <TextInput
        label={translateKey(en.equb.members.thisMembersShareAFullSavingIs100)}
        mode={textInputMode.OUTLINE}
        keyboardType="decimal-pad"
        value={plan.holderShare}
        disabled={disabled}
        onChangeText={(holderShare: string) =>
          onChange({ ...plan, holderShare })
        }
      />
      {plan.shareHolders.map((holder, index) => (
        <View
          key={index}
          style={[styles.row, { borderColor: colors.outlineVariant }]}
        >
          <View style={styles.grow}>
            <TextInput
              label={translateKey(en.equb.members.shareHolderName)}
              mode={textInputMode.OUTLINE}
              maxLength={200}
              value={holder.name}
              disabled={disabled}
              onChangeText={(name: string) =>
                setHolders(
                  plan.shareHolders.map((row, i) =>
                    i === index ? { ...row, name } : row,
                  ),
                )
              }
            />
            <TextInput
              label={translateKey(en.equb.members.theirShare)}
              mode={textInputMode.OUTLINE}
              keyboardType="decimal-pad"
              value={holder.share}
              disabled={disabled}
              onChangeText={(share: string) =>
                setHolders(
                  plan.shareHolders.map((row, i) =>
                    i === index ? { ...row, share } : row,
                  ),
                )
              }
            />
          </View>
          {!disabled ? (
            <IconButton
              accessibilityLabel={`Remove ${holder.name || i18n.t(translateKey(en.equb.members.shareHolder2))}`}
              icon={({ size }) => <Trash2 size={size} color={colors.error} />}
              onPress={() =>
                setHolders(plan.shareHolders.filter((_, i) => i !== index))
              }
            />
          ) : null}
        </View>
      ))}
      {!disabled && left > 0 ? (
        <Button
          mode="outlined"
          compact
          style={[styles.add, { borderColor: colors.outline }]}
          labelStyle={styles.addLabel}
          textColor={colors.onSurface}
          icon={({ size }) => <Plus size={size} color={colors.primary} />}
          onPress={() =>
            setHolders([
              ...plan.shareHolders,
              { name: "", share: fromParts(left) },
            ])
          }
        >
          {i18n.t(translateKey(en.equb.members.addShareHolder))}
        </Button>
      ) : null}
      <Text
        disableTranslation
        style={[
          styles.message,
          { color: message.ok ? colors.onSurfaceVariant : colors.error },
        ]}
      >
        {message.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 8,
    marginTop: 14,
  },
  headRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  shareText: { fontSize: scale(10.5) },
  shareValue: { fontFamily: "PlusJakartaSansBold" },
  addLabel: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansSemiBold" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 10,
  },
  grow: { flex: 1 },
  add: { alignSelf: "flex-start", borderRadius: 99 },
  message: { fontSize: scale(11) },
});
