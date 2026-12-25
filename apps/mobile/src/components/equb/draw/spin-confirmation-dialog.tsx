import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Dialog, IconButton, Portal, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import { ShieldCheck, X } from "lucide-react-native";
import { IconTile } from "@/src/components/ui/design-kit";
import { useDialogPop } from "./use-dialog-pop";

export function SpinConfirmationDialog({
  visible,
  phrase,
  onCancel,
  onStartSpin,
}: {
  visible: boolean;
  phrase: string;
  onCancel: () => void;
  onStartSpin: () => void;
}) {
  const { colors } = useTheme();
  const pop = useDialogPop(visible);
  const [enteredPhrase, setEnteredPhrase] = useState("");

  useEffect(() => {
    if (visible) setEnteredPhrase("");
  }, [phrase, visible]);

  return (
    <Portal>
      <Dialog
        visible={visible}
        onDismiss={onCancel}
        style={[{ backgroundColor: colors.surface, borderRadius: 18 }, pop]}
      >
        <IconButton
          accessibilityLabel={i18n.t(translateKey(en.common.close))}
          icon={({ size, color }) => <X size={size} color={color} />}
          size={16}
          mode="contained"
          containerColor={colors.secondaryContainer}
          iconColor={colors.onSurfaceVariant}
          onPress={onCancel}
          style={styles.close}
        />
        <View style={styles.icon}>
          <IconTile icon={ShieldCheck} tone="warning" size={48} />
        </View>
        <Dialog.Title style={[styles.title, { color: colors.onSurface }]}>
          {i18n.t(translateKey(en.equb.draw.spinConfirmationTitle))}
        </Dialog.Title>
        <Dialog.Content style={styles.content}>
          <Text
            disableTranslation
            style={[styles.prompt, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(translateKey(en.equb.draw.typeConfirmationPhraseToStart))}
          </Text>
          <View
            style={[
              styles.phraseBox,
              {
                backgroundColor: colors.secondaryContainer,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.phrase, { color: colors.primary }]}
            >
              {phrase}
            </Text>
          </View>
          <TextInput
            label={translateKey(en.equb.draw.confirmationPhrase)}
            accessibilityLabel={translateKey(en.equb.draw.confirmationPhrase)}
            mode={textInputMode.OUTLINE}
            autoCapitalize="characters"
            maxLength={phrase.length}
            value={enteredPhrase}
            onChangeText={setEnteredPhrase}
          />
        </Dialog.Content>
        <View style={styles.actions}>
          <Button
            title={translateKey(en.equb.draw.startSpin)}
            onPress={onStartSpin}
            disabled={enteredPhrase !== phrase}
            style={styles.button}
          />
        </View>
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
  icon: { alignItems: "center", paddingTop: 32 },
  title: { textAlign: "center", marginTop: 12 },
  phraseBox: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 14,
    marginVertical: 4,
  },
  content: { gap: 8 },
  prompt: { fontSize: scale(12), textAlign: "center" },
  phrase: {
    fontSize: scale(20),
    fontFamily: "GeistMonoBold",
    letterSpacing: 2,
    textAlign: "center",
    paddingVertical: 8,
  },
  actions: {
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  button: { marginBottom: 0 },
});
