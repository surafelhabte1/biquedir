import Button, { buttonMode } from "@/src/components/ui/button";
import { Trophy, X } from "lucide-react-native";
import { Text } from "@/src/components/ui/text";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Dialog, IconButton, Portal, useTheme } from "react-native-paper";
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
      ? { kind: "spin", label: i18n.t(translateKey(en.equb.spin)), round }
      : { kind: "round", round };

  return (
    <Portal>
      <Dialog
        visible={visible}
        // Closed only by the close icon: no backdrop tap or back button.
        dismissable={false}
        dismissableBackButton={false}
        style={{ backgroundColor: colors.surface, borderRadius: 18 }}
      >
        {!spinning ? (
          <IconButton
            accessibilityLabel={i18n.t(translateKey(en.common.close))}
            icon={({ size, color }) => <X size={size} color={color} />}
            size={16}
            mode="contained"
            containerColor={colors.secondaryContainer}
            iconColor={colors.onSurfaceVariant}
            onPress={onClose}
            style={styles.close}
          />
        ) : null}
        <Dialog.Title style={[styles.title, { color: colors.onSurface }]}>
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
            size={240}
          />
          {buyer ? (
            <View style={styles.buyerCard}>
              <Trophy size={16} color={colors.primary} />
              <Text
                disableTranslation
                numberOfLines={2}
                style={[styles.buyer, { color: colors.onSurface }]}
              >
                #{buyer.positionNumber} · {holders(buyer)}
              </Text>
            </View>
          ) : (
            <Text
              disableTranslation
              style={[styles.hint, { color: colors.onSurfaceVariant }]}
            >
              {i18n.t(translateKey(en.equb.draw.tapSpinToPickABuyerAtRandom), {
                spinLabel: i18n.t(translateKey(en.equb.spin)).toUpperCase(),
              })}
            </Text>
          )}
        </Dialog.Content>
        {buyer ? (
          <View style={styles.actions}>
            {buyer ? (
              <Button
                title={i18n.t(translateKey(en.equb.draw.useThisBuyer))}
                onPress={() => onPicked(buyer)}
                style={styles.button}
                contentStyle={styles.buttonContent}
                labelStyle={styles.buttonLabel}
              />
            ) : null}
          </View>
        ) : null}
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  close: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    margin: 0,
    // Paper's Dialog gives its first child a top margin; the close button is absolute.
    marginTop: 0,
    zIndex: 1,
  },
  title: {
    textAlign: "center",
    fontSize: scale(15),
    lineHeight: scale(21),
    fontFamily: "PlusJakartaSansBold",
    marginTop: 18,
    marginBottom: 8,
    paddingHorizontal: 44,
  },
  content: { alignItems: "center", gap: 8, paddingBottom: 12 },
  buyerCard: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  buyer: {
    flexShrink: 1,
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  hint: { fontSize: scale(10.5), textAlign: "center" },
  button: { marginBottom: 0 },
  buttonContent: { height: 42 },
  buttonLabel: { fontSize: scale(13) },
  actions: {
    alignSelf: "stretch",
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
});
