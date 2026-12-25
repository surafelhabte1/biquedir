import Button from "@/src/components/ui/button";
import { IconTile } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { Trophy } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";

/** Shown instead of the wheel when only one member is left to take a round. */
export function LastMemberCard({
  name,
  positionNumber,
  roundLabel,
  canConfirm,
  saving,
  onConfirm,
  unpaidCount = 0,
  blocked = false,
}: {
  name: string;
  positionNumber: number;
  roundLabel: string;
  canConfirm: boolean;
  saving: boolean;
  onConfirm: () => void;
  /** Positions that still owe this round; the payout waits until it is 0. */
  unpaidCount?: number;
  /** The member cannot be drawn yet (unpaid, not billed or shares incomplete). */
  blocked?: boolean;
}) {
  const waiting = unpaidCount > 0 || blocked;
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <IconTile icon={Trophy} tone="warning" size={56} />
      <Text
        disableTranslation
        style={[styles.caption, { color: colors.onSurfaceVariant }]}
      >
        {`${i18n.t(translateKey(en.equb.draw.lastMember))} · ${roundLabel}`}
      </Text>
      <Text
        disableTranslation
        numberOfLines={2}
        style={[styles.name, { color: colors.onSurface }]}
      >
        {name}
      </Text>
      <Text
        disableTranslation
        style={[styles.position, { color: colors.onSurfaceVariant }]}
      >
        {`${i18n.t(translateKey(en.common.position))} #${positionNumber}`}
      </Text>
      <Text
        disableTranslation
        style={[styles.hint, { color: colors.onSurfaceVariant }]}
      >
        {unpaidCount > 0
          ? i18n.t(translateKey(en.equb.draw.lastMemberAwaitingPayments), {
              count: unpaidCount,
            })
          : blocked
            ? i18n.t(translateKey(en.equb.draw.lastMemberNotReady))
            : i18n.t(
                translateKey(
                  canConfirm
                    ? en.equb.draw.lastMemberHint
                    : en.equb.draw.lastMemberWaiting,
                ),
              )}
      </Text>
      {canConfirm && waiting ? (
        <Button
          title={i18n.t(translateKey(en.equb.draw.confirmAndGoToPayout))}
          onPress={() => {}}
          disabled
          style={styles.button}
          contentStyle={styles.buttonContent}
          labelStyle={styles.buttonLabel}
        />
      ) : canConfirm ? (
        <Button
          title={i18n.t(translateKey(en.equb.draw.confirmAndGoToPayout))}
          onPress={onConfirm}
          loading={saving}
          disabled={saving}
          style={styles.button}
          contentStyle={styles.buttonContent}
          labelStyle={styles.buttonLabel}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 24,
    alignItems: "center",
    gap: 6,
  },
  caption: {
    marginTop: 6,
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  name: {
    fontSize: scale(18),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  position: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansMedium",
  },
  hint: {
    marginTop: 4,
    fontSize: scale(11),
    lineHeight: scale(16),
    textAlign: "center",
  },
  button: {
    alignSelf: "stretch",
    marginTop: 10,
    marginBottom: 0,
  },
  buttonContent: { height: 44 },
  buttonLabel: { fontSize: scale(13) },
});
