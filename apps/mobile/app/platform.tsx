import { useSignOut } from "@/src/hooks/use-sign-out";
import { IconTile } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { LogOut, ShieldUser } from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

const tr = (key: string) => i18n.t(translateKey(key));

export default function Platform() {
  const { colors } = useTheme();
  const { handleSignOut, signingOut } = useSignOut();
  const signOut = () => void handleSignOut();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.container}
      bounces={false}
    >
      <View style={[styles.hero, { backgroundColor: colors.primary }]}>
        <View style={styles.heroTop}>
          <Text disableTranslation style={styles.eyebrow}>
            {tr(en.app.platformAdministration).toUpperCase()}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr(en.app.signOut)}
            disabled={signingOut}
            onPress={signOut}
            style={styles.heroAction}
          >
            <LogOut size={20} color="#FFFFFF" />
          </Pressable>
        </View>
        <Text disableTranslation style={styles.title}>
          {tr(en.app.platformAccess)}
        </Text>
      </View>

      <View style={styles.body}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <IconTile icon={ShieldUser} tone="neutral" size={52} />
          <Text
            disableTranslation
            style={[styles.cardTitle, { color: colors.onSurface }]}
          >
            {tr(en.app.useTheWebPortal)}
          </Text>
          <Text
            disableTranslation
            style={[styles.description, { color: colors.onSurfaceVariant }]}
          >
            {tr(en.app.administrativeToolsAreNotYetAvailableInThisInterface)}
          </Text>
        </View>
      </View>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          disabled={signingOut}
          onPress={signOut}
          style={[
            styles.signOut,
            {
              backgroundColor: colors.error,
              opacity: signingOut ? 0.6 : 1,
            },
          ]}
        >
          <LogOut size={17} color={colors.onError} />
          <Text
            disableTranslation
            style={[styles.signOutText, { color: colors.onError }]}
          >
            {tr(en.app.signOut)}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1 },
  hero: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 64,
    gap: 14,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  eyebrow: {
    flex: 1,
    color: "rgba(255,255,255,0.75)",
    fontSize: scale(10),
    letterSpacing: 1.2,
    fontFamily: "PlusJakartaSansBold",
  },
  heroAction: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  title: {
    color: "#FFFFFF",
    fontSize: scale(21),
    fontFamily: "PlusJakartaSansBold",
  },
  body: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    paddingHorizontal: 16,
    marginTop: -44,
    gap: 12,
  },
  card: {
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 24,
    gap: 8,
  },
  cardTitle: {
    marginTop: 6,
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  description: {
    fontSize: scale(12),
    lineHeight: scale(19),
    textAlign: "center",
  },
  footer: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    marginTop: "auto",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 20,
  },
  signOut: {
    height: 48,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  signOutText: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
});
