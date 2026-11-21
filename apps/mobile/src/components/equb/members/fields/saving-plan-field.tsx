import { StaticSelect } from "@/src/components/common/static-select";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { View } from "react-native";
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
        label="Saving amount (one full saving takes one position)"
        placeholder="Select saving"
        options={savingOptions}
        value={plan.choice}
        onChangeText={(choice) => {
          if (!disabled) choose(choice as SavingChoice);
        }}
      />
      {plan.choice === "custom" ? (
        <TextInput
          label="How many full savings (up to 20)"
          mode={textInputMode.OUTLINE}
          keyboardType="number-pad"
          value={plan.count}
          disabled={disabled}
          onChangeText={(count: string) =>
            change({ ...plan, count, positions: mode === "add" ? [] : plan.positions })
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
            placeholder="Select a position"
            options={Array.from({ length: capacity }, (_, i) => i + 1).map((no) => {
              const holder = othersHolding.get(no);
              return {
                value: String(no),
                label: ownPositions.includes(no)
                  ? `${no} (current)`
                  : holder
                    ? `${no} - ${holder.name} (swap)`
                    : `${no} - not taken`,
              };
            })}
            value={plan.positions[0] ? String(plan.positions[0]) : undefined}
            onChangeText={(no) => {
              if (!disabled) change({ ...plan, positions: [Number(no)] });
            }}
          />
          <Text disableTranslation style={{ fontSize: scale(11), color: colors.onSurfaceVariant, marginTop: 4 }}>
            Choosing a position another member holds swaps the two.
          </Text>
        </View>
      )}

      {errorMessage ? (
        <Text disableTranslation style={{ fontSize: scale(11), color: colors.error, marginTop: 6 }}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}
