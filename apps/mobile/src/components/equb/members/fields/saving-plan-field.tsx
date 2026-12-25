import { StaticSelect } from "@/src/components/common/static-select";
import { Text } from "@/src/components/ui/text";
import { Pressable, StyleSheet, View } from "react-native";
import { CircleMinus, CirclePlus } from "lucide-react-native";
import i18n from "@/i18n";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  emptySavingPlan,
  positionCountOf,
  savingOptions,
  type SavingChoice,
  type SavingPlan,
} from "../types";
import { PositionPicker } from "./position-picker";
import { ShareHoldersEditor } from "./share-holders-editor";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

/**
 * FormWrapper field element for how a member saves: the saving choice, a
 * custom count, a shared position's shares, and the positions they hold.
 * These depend on each other, so they live in one field value.
 *
 * mode "add" picks every position; mode "edit" picks the one position to move
 * to (another member's position swaps the two).
 */
export function SavingPlanField({
  value,
  onChangeText,
  errorMessage,
  mode,
  capacity,
  holders,
  ownPositions = [],
  disabled,
  hint,
}: {
  value?: SavingPlan | "";
  onChangeText?: (plan: SavingPlan) => void;
  error?: boolean;
  errorMessage?: string;
  mode: "add" | "edit";
  capacity: number;
  holders: Map<number, { name: string }>;
  ownPositions?: number[];
  disabled?: boolean;
  /** Shown under the saving amount, e.g. "Carried over from the previous cycle." */
  hint?: string;
}) {
  const { colors } = useTheme();
  const plan = value || emptySavingPlan;
  const change = (next: SavingPlan) => onChangeText?.(next);

  function choose(choice: SavingChoice) {
    if (choice === plan.choice) return;
    change({
      ...plan,
      choice,
      holderShare: choice === "shared" ? "0.5" : "1",
      shareHolders: choice === "shared" ? plan.shareHolders : [],
      // A new saving needs its positions chosen again when adding.
      positions: mode === "add" ? [] : plan.positions,
    });
  }

  // Positions held by others; in edit mode the member's own are not "taken".
  const othersHolding = new Map(
    [...holders].filter(([no]) => !ownPositions.includes(no)),
  );

  return (
    <View style={{ marginTop: 4 }}>
      <StaticSelect
        label={translateKey(
          en.equb.members.savingAmountOneFullSavingTakesOnePosition,
        )}
        placeholder={translateKey(en.equb.members.selectSaving)}
        options={savingOptions}
        value={plan.choice}
        onChangeText={(choice) => {
          if (!disabled) choose(choice as SavingChoice);
        }}
      />
      {hint ? (
        <Text
          disableTranslation
          style={{
            fontSize: scale(10.5),
            color: colors.onSurfaceVariant,
            marginTop: 4,
          }}
        >
          {i18n.t(hint)}
        </Text>
      ) : null}
      {plan.choice === "custom" ? (
        <CountStepper
          label={translateKey(en.equb.members.howManyFullSavingsUpTo20)}
          value={Number(plan.count) || 1}
          min={1}
          max={20}
          disabled={disabled}
          onChange={(count) =>
            change({
              ...plan,
              count: String(count),
              positions: mode === "add" ? [] : plan.positions,
            })
          }
        />
      ) : null}
      {plan.choice === "shared" ? (
        <ShareHoldersEditor plan={plan} onChange={change} disabled={disabled} />
      ) : null}

      {mode === "add" ? (
        <PositionPicker
          capacity={capacity}
          holders={holders}
          chosen={plan.positions}
          needed={positionCountOf(plan)}
          onChange={(positions) => change({ ...plan, positions })}
          disabled={disabled}
        />
      ) : (
        <View style={{ marginTop: 4 }}>
          <StaticSelect
            label={ownPositions.length > 1 ? "Position to move" : "Position"}
            placeholder={translateKey(en.equb.members.selectAPosition)}
            options={Array.from({ length: capacity }, (_, i) => i + 1).map(
              (no) => {
                const holder = othersHolding.get(no);
                return {
                  value: String(no),
                  label: ownPositions.includes(no)
                    ? `${no} (current)`
                    : holder
                      ? `${no} - ${holder.name} (swap)`
                      : `${no} - not taken`,
                };
              },
            )}
            value={plan.positions[0] ? String(plan.positions[0]) : undefined}
            onChangeText={(no) => {
              if (!disabled) change({ ...plan, positions: [Number(no)] });
            }}
          />
          <Text
            disableTranslation
            style={{
              fontSize: scale(11),
              color: colors.onSurfaceVariant,
              marginTop: 4,
            }}
          >
            {translateKey(
              en.equb.members.choosingAPositionAnotherMemberHoldsSwapsTheTwo,
            )}
          </Text>
        </View>
      )}

      {errorMessage ? (
        <Text
          disableTranslation
          style={{ fontSize: scale(11), color: colors.error, marginTop: 6 }}
        >
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

/** Bordered "−  N  +" control for a whole-number count. */
function CountStepper({
  label,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const { colors } = useTheme();
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && value < max;
  return (
    <View style={stepperStyles.field}>
      <Text
        disableTranslation
        style={[stepperStyles.label, { color: colors.onSurface }]}
      >
        {i18n.t(label)}
      </Text>
      <View
        style={[
          stepperStyles.box,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Decrease"
          disabled={!canDecrease}
          onPress={() => onChange(value - 1)}
          hitSlop={8}
          style={{ opacity: canDecrease ? 1 : 0.35 }}
        >
          <CircleMinus size={24} color={colors.primary} />
        </Pressable>
        <Text
          disableTranslation
          style={[stepperStyles.value, { color: colors.onSurface }]}
        >
          {value}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Increase"
          disabled={!canIncrease}
          onPress={() => onChange(value + 1)}
          hitSlop={8}
          style={{ opacity: canIncrease ? 1 : 0.35 }}
        >
          <CirclePlus size={24} color={colors.primary} />
        </Pressable>
      </View>
    </View>
  );
}

const stepperStyles = StyleSheet.create({
  field: { gap: 6, marginTop: 12 },
  label: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  box: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: 50,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  value: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
  },
});
