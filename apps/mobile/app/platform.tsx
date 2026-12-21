import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { LogOut } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { useSignOut } from "@/src/hooks/use-sign-out";

export default function Platform() {
  const { colors } = useTheme();
  const { handleSignOut, signingOut } = useSignOut();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.container}
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outline,
          },
        ]}
      >
        <Text
          disableTranslation
          style={[styles.eyebrow, { color: colors.primary }]}
        >
          {translateKey(en.app.platformADMINISTRATION)}
        </Text>
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {translateKey(en.app.platformAccess)}
        </Text>
        <Text
          disableTranslation
          style={[styles.description, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(
            en.app.administrativeToolsAreNotYetAvailableInThisInterface,
          )}
        </Text>
        <Button
          title={translateKey(en.app.signOut)}
          onPress={handleSignOut}
          disabled={signingOut}
          mode={buttonMode.OUTLINE}
          tranparent
          style={{
            ...styles.link,
            borderColor: colors.outline,
          }}
          contentStyle={styles.linkContent}
          textColor={colors.primary}
          labelStyle={styles.linkLabel}
          icon={(props: { color: string; size: number }) => (
            <LogOut {...props} />
          )}
          iconPosition="leading"
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    padding: 24,
    borderWidth: 1,
    borderRadius: 18,
  },
  eyebrow: {
    fontSize: scale(9),
    letterSpacing: 2,
    fontFamily: "PlusJakartaSansBold",
    marginBottom: 12,
  },
  title: {
    fontSize: scale(20),
    lineHeight: scale(32),
    fontFamily: "PlusJakartaSansBold",
    marginBottom: 8,
  },
  description: {
    fontSize: scale(12),
    lineHeight: scale(22),
    marginBottom: 24,
  },
  link: {
    borderWidth: 1,
    borderRadius: 7,
    marginBottom: 0,
  },
  linkContent: {
    height: 44,
    paddingHorizontal: 12,
  },
  linkLabel: {
    fontSize: scale(12),
  },
});
