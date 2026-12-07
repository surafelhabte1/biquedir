import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Dialog, Portal, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export type RevealedWinner = { positionNumber: number; name: string; caption: string };

// The card that pops when the wheel stops: the drawn winner, or a sale buyer.
export function WinnerDialog({
  title,
  badge,
  winner,
  onDismiss,
  actions,
}: {
  title: string;
  badge?: string;
  winner: RevealedWinner | null;
  onDismiss?: () => void;
  actions?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Portal>
      <Dialog
        visible={Boolean(winner)}
        onDismiss={onDismiss}
        dismissable={Boolean(onDismiss)}
        style={{ backgroundColor: colors.surface, borderRadius: 18 }}
      >
        <Dialog.Title style={{ color: colors.onSurface, textAlign: "center" }}>{title}</Dialog.Title>
        {winner ? (
          <Dialog.Content style={styles.content}>
            {badge ? (
              <Text
                disableTranslation
                style={[styles.badge, { backgroundColor: colors.primaryContainer, color: colors.primary }]}
              >
                {badge}
              </Text>
            ) : null}
            <View style={[styles.position, { backgroundColor: colors.primary }]}>
              <Text disableTranslation style={[styles.positionText, { color: colors.onPrimary }]}>
                {winner.positionNumber}
              </Text>
            </View>
            <Text disableTranslation style={[styles.name, { color: colors.onSurface }]}>
              {winner.name}
            </Text>
            <Text disableTranslation style={[styles.caption, { color: colors.onSurfaceVariant }]}>
              {winner.caption}
            </Text>
          </Dialog.Content>
        ) : null}
        <View style={styles.actions}>
          {actions ??
            (onDismiss ? (
              <Button
                title={translateKey(en.common.close, "common.close")}
                onPress={onDismiss}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
              />
            ) : null)}
        </View>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: "center", gap: 8 },
  badge: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansBold",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: "hidden",
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  position: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  positionText: {
    fontSize: scale(26),
    fontFamily: "PlusJakartaSansBold",
  },
  name: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  caption: { fontSize: scale(12) },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
});
