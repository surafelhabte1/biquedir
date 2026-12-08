import { signOut } from "@/lib/auth/auth-client";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import type { ProductCode } from "../../../packages/contracts/src/platform/product";
import { router } from "expo-router";
import { ChevronRight, LogOut } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme, type MD3Theme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type DestinationRowProps = {
  label: string;
  onPress: () => void;
  colors: Pick<MD3Theme["colors"], "outline" | "surface" | "primary">;
};

function DestinationRow({ label, onPress, colors }: DestinationRowProps) {
  return (
    <Button
      title={label}
      onPress={onPress}
      mode={buttonMode.CONTAINED}
      tranparent
      icon={(props: { color: string; size: number }) => (
        <ChevronRight {...props} />
      )}
      style={{
        ...styles.destination,
        borderColor: colors.outline,
        backgroundColor: colors.surface,
      }}
      contentStyle={styles.destinationContent}
      textColor={colors.primary}
      labelStyle={styles.destinationLabel}
    />
  );
}

export default function Contexts() {
  const { colors } = useTheme();
  const clearPersistedUserData = useUserStore(
    (state) => state.clearPersistedUserData,
  );
  const clearSelection = useTenantStore((state) => state.clearSelection);
  const setSkipOnBoarding = useTenantStore((state) => state.setSkipOnBoarding);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      await clearPersistedUserData();
      clearSelection();
      setSkipOnBoarding(false);
      router.replace("/(onBoarding)");
    } catch (signOutError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.app.couldntSignOut),
        text2: getErrorMessage(
          signOutError,
          translateKey(
            en.language.error.description,
            "language.error.description",
          ),
        ),
      });
    } finally {
      setSigningOut(false);
    }
  };

  const renderSignOut = () => (
    <Button
      title={
        signingOut
          ? translateKey(en.app.signingOut)
          : translateKey(en.app.signOut)
      }
      mode={buttonMode.TEXT}
      tranparent
      icon={(props: { color: string; size: number }) => <LogOut {...props} />}
      disabled={signingOut}
      onPress={handleSignOut}
      style={styles.signOut}
      contentStyle={styles.signOutContent}
      textColor={colors.onSurfaceVariant}
      labelStyle={styles.signOutLabel}
    />
  );

  const cardStyle = [
    styles.card,
    {
      backgroundColor: colors.surface,
      borderColor: colors.outline,
      shadowColor: colors.onBackground,
    },
  ];

  const products: ProductCode[] = ["EDIR", "EQUB"];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.frame}>
        <View style={styles.brand}>
          <View style={[styles.brandMark, { backgroundColor: colors.primary }]}>
            <Text
              disableTranslation
              style={[styles.brandLetter, { color: colors.onPrimary }]}
            >
              B
            </Text>
          </View>
          <Text
            disableTranslation
            style={[styles.brandName, { color: colors.onSurface }]}
          >
            BIQUEDIR
          </Text>
        </View>

        <View style={cardStyle}>
          <Text
            disableTranslation
            style={[styles.eyebrow, { color: colors.primary }]}
          >
            {translateKey(en.common.products)}
          </Text>
          <Text
            disableTranslation
            style={[styles.title, { color: colors.onSurface }]}
          >
            {translateKey(en.edir.edirworkspacetsx.chooseAProduct)}
          </Text>
          <Text
            disableTranslation
            style={[styles.description, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(
              en.app.selectEdirOrEqubToSeeTheOrganizationsAvailableToYou,
            )}
          </Text>
          <View
            style={[
              styles.group,
              {
                borderTopColor: colors.outline,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              },
            ]}
          >
            {products.map((product) => (
              <DestinationRow
                key={product}
                label={product}
                onPress={() =>
                  router.push({
                    pathname: "/workspaces/[product]",
                    params: { product },
                  })
                }
                colors={colors}
              />
            ))}
          </View>
          {renderSignOut()}
        </View>

        <Text
          disableTranslation
          style={[styles.footer, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(
            en.app.organizationManagementWithBiquedir,
            "app.organizationManagementWithBiquedir",
          )}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 36,
  },
  frame: {
    width: "100%",
    maxWidth: 480,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginBottom: 28,
  },
  brandMark: {
    width: scale(38),
    height: scale(38),
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  brandLetter: {
    fontSize: scale(20),
    fontFamily: "PlusJakartaSansBold",
  },
  brandName: {
    fontSize: scale(18),
    letterSpacing: 2,
    fontFamily: "PlusJakartaSansBold",
  },
  card: {
    padding: 24,
    borderWidth: 1,
    borderRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 18,
    elevation: 2,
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
    marginBottom: 22,
  },
  group: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 16,
    marginBottom: 20,
  },
  destination: {
    borderWidth: 1,
    borderRadius: 8,
    marginBottom: 0,
  },
  destinationContent: {
    height: 48,
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  destinationLabel: {
    flex: 1,
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  signOut: {
    marginTop: 4,
    marginBottom: 0,
  },
  signOutContent: {
    height: 40,
  },
  signOutLabel: {
    fontSize: scale(13),
  },
  footer: {
    fontSize: scale(12),
    textAlign: "center",
    marginTop: 22,
  },
});
