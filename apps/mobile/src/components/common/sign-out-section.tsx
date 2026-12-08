import { LogOut } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useSignOut } from "@/src/hooks/use-sign-out";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export function SignOutSection() {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const { handleSignOut, signingOut } = useSignOut();

  const confirmSignOut = () => {
    closeBottomSheet();
    void handleSignOut();
  };

  const showConfirmation = () => {
    openBottomSheet({
      fitToContents: true,
      showCloseIcon: false,
      containerStyle: {
        header: { paddingHorizontal: 16 },
        body: { paddingHorizontal: 16 },
      },
      children: (
        <View style={styles.confirmation}>
          <Text
            disableTranslation
            style={[styles.prompt, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.app.confirmSignOut, "app.confirmSignOut")}
          </Text>
          <View style={styles.actions}>
            <Button
              title={translateKey(en.common.cancel, "common.cancel")}
              mode={buttonMode.OUTLINE}
              onPress={closeBottomSheet}
              style={styles.action}
              contentStyle={styles.actionContent}
              textColor={colors.onSurface}
            />
            <Button
              title={translateKey(en.app.signOut)}
              mode={buttonMode.CONTAINED}
              onPress={confirmSignOut}
              style={styles.action}
              contentStyle={{
                ...styles.actionContent,
                backgroundColor: colors.error,
              }}
            />
          </View>
        </View>
      ),
    });
  };

  return (
    <View style={styles.container}>
      <View style={styles.buttonWrap}>
        <Button
          title={
            signingOut
              ? translateKey(en.app.signingOut)
              : translateKey(en.app.signOut)
          }
          mode={buttonMode.TEXT}
          tranparent
          icon={(props: { color: string; size: number }) => (
            <LogOut {...props} />
          )}
          disabled={signingOut}
          onPress={showConfirmation}
          style={styles.mainButton}
          contentStyle={styles.mainButtonContent}
          textColor={colors.error}
          labelStyle={styles.mainButtonLabel}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    marginTop: "auto",
    paddingTop: 16,
  },
  buttonWrap: {
    width: 200,
    maxWidth: "100%",
  },
  mainButton: {
    marginBottom: 0,
  },
  mainButtonContent: {
    height: 44,
  },
  mainButtonLabel: {
    fontSize: scale(13),
  },
  confirmation: {
    gap: 16,
    paddingBottom: 8,
  },
  prompt: {
    fontSize: scale(13),
    lineHeight: scale(20),
    textAlign: "center",
  },
  actions: {
    gap: 8,
  },
  action: {
    marginBottom: 0,
  },
  actionContent: {
    height: 46,
  },
});
