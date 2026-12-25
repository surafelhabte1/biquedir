import { IconTile } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { Trash2, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  Button,
  Dialog,
  IconButton,
  Portal,
  useTheme,
} from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

// No 0/O or 1/I so the phrase is easy to read and retype.
const PHRASE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function randomPhrase(length = 6) {
  let phrase = "";
  for (let index = 0; index < length; index += 1) {
    phrase += PHRASE_CHARS[Math.floor(Math.random() * PHRASE_CHARS.length)];
  }
  return phrase;
}

/** Asks the user to retype a 6-character phrase before deleting the bylaws. */
export function DeleteBylawsDialog({
  visible,
  phrase,
  loading,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  phrase: string;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { colors } = useTheme();
  const [entered, setEntered] = useState("");

  useEffect(() => {
    if (visible) setEntered("");
  }, [phrase, visible]);

  const matches = entered.trim().toUpperCase() === phrase;

  return (
    <Portal>
      <Dialog
        visible={visible}
        onDismiss={loading ? undefined : onCancel}
        style={{ backgroundColor: colors.surface, borderRadius: 18 }}
      >
        <IconButton
          accessibilityLabel={i18n.t(translateKey(en.common.close))}
          icon={({ size, color }) => <X size={size} color={color} />}
          size={16}
          mode="contained"
          containerColor={colors.secondaryContainer}
          iconColor={colors.onSurfaceVariant}
          onPress={onCancel}
          disabled={loading}
          style={styles.close}
        />
        <View style={styles.icon}>
          <IconTile icon={Trash2} tone="danger" size={44} />
        </View>
        <Dialog.Title style={[styles.title, { color: colors.onSurface }]}>
          {i18n.t(translateKey(en.bylaws.deleteBylawsConfirm))}
        </Dialog.Title>
        <Dialog.Content style={styles.content}>
          <Text
            disableTranslation
            style={[styles.prompt, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(translateKey(en.bylaws.deleteBylawsWarning))}
          </Text>
          <Text
            disableTranslation
            style={[styles.prompt, { color: colors.onSurface }]}
          >
            {i18n.t(translateKey(en.bylaws.typePhraseToDelete))}
          </Text>
          <View
            style={[
              styles.phraseBox,
              {
                backgroundColor: colors.errorContainer,
                borderColor: colors.error,
              },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.phrase, { color: colors.error }]}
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
            value={entered}
            onChangeText={setEntered}
          />
        </Dialog.Content>
        <View style={styles.actions}>
          <Button
            mode="contained"
            onPress={onConfirm}
            loading={loading}
            disabled={!matches || loading}
            buttonColor={colors.error}
            textColor={colors.onError}
            style={styles.button}
            contentStyle={styles.buttonContent}
            labelStyle={styles.buttonLabel}
          >
            {i18n.t(translateKey(en.bylaws.deleteBylaws))}
          </Button>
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
  icon: { alignItems: "center", paddingTop: 28 },
  title: { textAlign: "center", marginTop: 10, fontSize: scale(15) },
  content: { gap: 8 },
  prompt: { fontSize: scale(11.5), lineHeight: scale(17), textAlign: "center" },
  phraseBox: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 12,
    marginVertical: 2,
  },
  phrase: {
    fontSize: scale(18),
    fontFamily: "GeistMonoBold",
    letterSpacing: 3,
    textAlign: "center",
    paddingVertical: 6,
  },
  actions: { paddingHorizontal: 20, paddingBottom: 16 },
  button: { borderRadius: 12 },
  buttonContent: { height: 46 },
  buttonLabel: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
});
