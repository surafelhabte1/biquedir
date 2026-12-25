import { Text } from "@/src/components/ui/text";
import { useRef, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Dialog, IconButton, Portal, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import { Trophy, X } from "lucide-react-native";
import { Pill, toneColors, type Tone } from "@/src/components/ui/design-kit";
import i18n from "@/i18n";
import { useDialogPop } from "./use-dialog-pop";

export type RevealedWinner = {
  positionNumber: number;
  name: string;
  caption: string;
};

// The card that pops when the wheel stops: the drawn winner, or a sale buyer.
type WinnerDialogProps = {
  title: string;
  badge?: string;
  badgeTone?: Tone;
  winner: RevealedWinner | null;
  onDismiss?: () => void;
  actions?: ReactNode;
};

export function WinnerDialog(props: WinnerDialogProps) {
  const visible = Boolean(props.winner);
  // Keep showing the last content while the dialog animates out, so it fades
  // and shrinks as a whole instead of emptying first.
  const lastShown = useRef(props);
  if (visible) lastShown.current = props;
  const {
    title,
    badge,
    badgeTone = "primary",
    winner,
    onDismiss,
    actions,
  } = visible ? props : lastShown.current;
  const theme = useTheme();
  const { colors } = theme;
  const gold = toneColors(theme, "warning");
  const pop = useDialogPop(visible);
  return (
    <Portal>
      <Dialog
        visible={visible}
        // Closed only by the close icon: no backdrop tap or back button.
        dismissable={false}
        dismissableBackButton={false}
        style={[styles.dialog, { backgroundColor: colors.surface }, pop]}
      >
        {onDismiss ? (
          <IconButton
            accessibilityLabel={i18n.t(translateKey(en.common.close))}
            icon={({ size, color }) => <X size={size} color={color} />}
            size={16}
            mode="contained"
            containerColor={colors.secondaryContainer}
            iconColor={colors.onSurfaceVariant}
            onPress={visible ? onDismiss : undefined}
            style={styles.close}
          />
        ) : null}
        {winner ? (
          <View style={[styles.content, actions ? null : styles.contentOnly]}>
            <View style={[styles.trophyRing, { backgroundColor: gold.bg }]}>
              <Trophy size={34} color={gold.fg} strokeWidth={2.2} />
            </View>
            <Text
              disableTranslation
              style={[styles.caption, { color: colors.onSurfaceVariant }]}
            >
              {`${title} · ${winner.caption}`}
            </Text>
            <Text
              disableTranslation
              style={[styles.name, { color: colors.onSurface }]}
            >
              {winner.name}
            </Text>
            <Text
              disableTranslation
              style={[styles.position, { color: colors.onSurfaceVariant }]}
            >
              {`${i18n.t(translateKey(en.common.position))} #${winner.positionNumber}`}
            </Text>
            {badge ? (
              <View style={styles.badge}>
                <Pill label={badge} tone={badgeTone} />
              </View>
            ) : null}
          </View>
        ) : null}
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { borderRadius: 22, paddingTop: 22 },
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
  content: {
    alignItems: "center",
    paddingHorizontal: 20,
    gap: 4,
  },
  trophyRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  caption: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    textAlign: "center",
  },
  name: {
    fontSize: scale(21),
    lineHeight: scale(27),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  position: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansMedium",
    textAlign: "center",
  },
  badge: { marginTop: 6 },
  contentOnly: { paddingBottom: 24 },
  actions: {
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
  },
});
