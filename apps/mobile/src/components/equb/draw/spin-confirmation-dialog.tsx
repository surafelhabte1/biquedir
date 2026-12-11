import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Dialog, Portal, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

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
  const [enteredPhrase, setEnteredPhrase] = useState("");

  useEffect(() => {
    if (visible) setEnteredPhrase("");
  }, [phrase, visible]);

  return (
    <Portal>
      <Dialog
        visible={visible}
        onDismiss={onCancel}
        style={{ backgroundColor: colors.surface, borderRadius: 18 }}
      >
        <Dialog.Title style={[styles.title, { color: colors.onSurface }]}>
          {i18n.t(translateKey(en.equb.draw.spinConfirmationTitle))}
        </Dialog.Title>
        <Dialog.Content style={styles.content}>
          <Text
            disableTranslation
            style={[styles.prompt, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(
              translateKey(en.equb.draw.typeConfirmationPhraseToStart),
            )}
          </Text>
          <Text
            disableTranslation
            style={[styles.phrase, { color: colors.primary }]}
          >
            {phrase}
          </Text>
          <TextInput
            label={translateKey(en.equb.draw.confirmationPhrase)}
            accessibilityLabel={translateKey(
              en.equb.draw.confirmationPhrase,
            )}
            mode={textInputMode.OUTLINE}
            autoCapitalize="characters"
            autoFocus
            maxLength={phrase.length}
            value={enteredPhrase}
            onChangeText={setEnteredPhrase}
          />
        </Dialog.Content>
        <View style={styles.actions}>
          <Button
            title={translateKey(en.common.cancel)}
            onPress={onCancel}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
            style={styles.button}
          />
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
  title: { textAlign: "center" },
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
