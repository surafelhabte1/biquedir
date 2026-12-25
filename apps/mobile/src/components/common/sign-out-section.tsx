import { LogOut } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useSignOut } from "@/src/hooks/use-sign-out";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

const tr = (key: string) => i18n.t(translateKey(key));

function SignOutConfirmation({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { colors } = useTheme();

  return (
    <View style={styles.confirmation}>
      <View style={styles.copy}>
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {tr(en.app.signOutTitle)}
        </Text>
        <Text
          disableTranslation
          style={[styles.prompt, { color: colors.onSurfaceVariant }]}
        >
          {tr(en.app.confirmSignOut)}
        </Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          onPress={onCancel}
          style={[
            styles.action,
            styles.cancel,
            { borderColor: colors.outline, backgroundColor: colors.surface },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.actionText, { color: colors.onSurface }]}
          >
            {tr(en.common.cancel)}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onConfirm}
          style={[styles.action, { backgroundColor: colors.error }]}
        >
          <LogOut size={16} color={colors.onError} />
          <Text
            disableTranslation
            style={[styles.actionText, { color: colors.onError }]}
          >
            {tr(en.app.signOut)}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Opens the sign-out confirmation sheet. */
export function useSignOutConfirmation() {
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const { handleSignOut, signingOut } = useSignOut();
  const confirm = () =>
    openBottomSheet({
      snapPoints: "auto",
      showCloseIcon: false,
      containerStyle: {
        header: { paddingHorizontal: 16 },
        body: { paddingHorizontal: 16 },
      },
      children: (
        <SignOutConfirmation
          onCancel={closeBottomSheet}
          onConfirm={() => {
            closeBottomSheet();
            void handleSignOut();
          }}
        />
      ),
    });
  return { confirm, signingOut };
}

export function SignOutSection({
  outlined = false,
}: {
  /** Full-width red outlined button (member More screen). */
  outlined?: boolean;
} = {}) {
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
      snapPoints: "auto",
      showCloseIcon: false,
      containerStyle: {
        header: { paddingHorizontal: 16 },
        body: { paddingHorizontal: 16 },
      },
      children: (
        <SignOutConfirmation
          onCancel={closeBottomSheet}
          onConfirm={confirmSignOut}
        />
      ),
    });
  };

  if (outlined) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr(en.app.signOut)}
        disabled={signingOut}
        onPress={showConfirmation}
        style={[
          styles.outlined,
          {
            borderColor: colors.error,
            backgroundColor: colors.surface,
            opacity: signingOut ? 0.6 : 1,
          },
        ]}
      >
        <LogOut size={18} color={colors.error} />
        <Text
          disableTranslation
          style={[styles.outlinedText, { color: colors.error }]}
        >
          {tr(en.app.signOut)}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.buttonWrap}>
        <Button
          title={translateKey(en.app.signOut)}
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
  outlined: {
    height: 48,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  outlinedText: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  mainButtonContent: {
    height: 44,
  },
  mainButtonLabel: {
    fontSize: scale(13),
  },
  confirmation: {
    alignItems: "center",
    gap: 12,
    paddingTop: 4,
    paddingBottom: 20,
  },
  copy: { alignItems: "center", gap: 4 },
  title: { fontSize: scale(15), fontFamily: "PlusJakartaSansBold" },
  prompt: {
    fontSize: scale(11.5),
    lineHeight: scale(17),
    textAlign: "center",
  },
  actions: { alignSelf: "stretch", flexDirection: "row", gap: 10 },
  action: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  cancel: { borderWidth: 1 },
  actionText: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
});
