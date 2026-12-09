import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Dialog, Portal, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { SpinWheel, type HubState } from "../spin-wheel";
import { holders, type EligiblePosition } from "../types";
import { useWheelSpin } from "../use-wheel-spin";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

// Spins the wheel among the registered buyers who have paid this round.
export function BuyerSpinDialog({
  visible,
  round,
  entries,
  onPicked,
  onClose,
}: {
  visible: boolean;
  round: number;
  entries: EligiblePosition[];
  onPicked: (buyer: EligiblePosition) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { rotation, spinTo, reset } = useWheelSpin();
  const [spinning, setSpinning] = useState(false);
  const [winnerIndex, setWinnerIndex] = useState<number | null>(null);
  const buyer = winnerIndex !== null ? entries[winnerIndex] : undefined;

  useEffect(() => {
    if (!visible) {
      setWinnerIndex(null);
      setSpinning(false);
      reset();
    }
  }, [visible, reset]);

  const spin = () => {
    if (spinning || entries.length === 0) return;
    const index = Math.floor(Math.random() * entries.length);
    setWinnerIndex(null);
    setSpinning(true);
    spinTo(index, entries.length, () => {
      setSpinning(false);
      setWinnerIndex(index);
    });
  };

  const hub: HubState = spinning
    ? { kind: "spinning" }
    : winnerIndex === null
      ? { kind: "spin", label: i18n.t(translateKey(en.equb.spin)) }
      : { kind: "round", round };

  return (
    <Portal>
      <Dialog
        visible={visible}
        onDismiss={spinning ? undefined : onClose}
        dismissable={!spinning}
        style={{ backgroundColor: colors.surface, borderRadius: 18 }}
      >
        <Dialog.Title style={{ color: colors.onSurface, textAlign: "center" }}>
          {buyer
            ? i18n.t(translateKey(en.equb.draw.buyerDrawn))
            : i18n.t(translateKey(en.equb.draw.spinForRound), { round })}
        </Dialog.Title>
        <Dialog.Content style={styles.content}>
          <SpinWheel
            entries={entries}
            winnerIndex={winnerIndex}
            rotation={rotation}
            hub={hub}
            onPressHub={spin}
            size={260}
          />
          {buyer ? (
            <Text
              disableTranslation
              style={[styles.buyer, { color: colors.onSurface }]}
            >
              #{buyer.positionNumber} · {holders(buyer)}
            </Text>
          ) : (
            <Text
              disableTranslation
              style={[styles.hint, { color: colors.onSurfaceVariant }]}
            >
              {i18n.t(
                translateKey(en.equb.draw.tapSpinToPickABuyerAtRandom),
                { spinLabel: i18n.t(translateKey(en.equb.spin)).toUpperCase() },
              )}
            </Text>
          )}
        </Dialog.Content>
        <View style={styles.actions}>
          <Button
            title={
              buyer
                ? translateKey(en.equb.draw.spinAgain)
                : translateKey(en.common.cancel)
            }
            onPress={buyer ? spin : onClose}
            disabled={spinning}
            mode={buttonMode.TEXT}
            tranparent
            textColor={colors.primary}
            style={{ marginBottom: 0 }}
          />
          {buyer ? (
            <Button
              title={i18n.t(translateKey(en.equb.draw.useThisBuyer))}
              onPress={() => onPicked(buyer)}
              style={{ marginBottom: 0 }}
            />
          ) : null}
        </View>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: "center", gap: 10 },
  buyer: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  hint: { fontSize: scale(11) },
  actions: {
    alignSelf: "stretch",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
});
