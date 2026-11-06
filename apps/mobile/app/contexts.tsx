import { signOut } from "@/lib/auth/auth-client";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";
import Toast from "@/src/utils/toast";
import type { ProductCode } from "../../../packages/contracts/src/platform/product";
import type { WorkspaceResolution } from "../../../packages/contracts/src/platform/workspace-resolution";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ChevronRight, LogOut } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useTheme, type MD3Theme } from "react-native-paper";
import { scale } from "react-native-size-matters";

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
  const userId = useUserStore((state) => state.userData.id);
  const clearPersistedUserData = useUserStore(
    (state) => state.clearPersistedUserData,
  );
  const { setTenant, clearSelection } = useTenantStore((state) => state);
  const [signingOut, setSigningOut] = useState(false);
  const {
    data: resolution,
    error,
    isLoading,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["workspace-resolution", userId],
    queryFn: () =>
      apiRequest<WorkspaceResolution>("/api/platform/workspace-resolution"),
    retry: false,
  });

  const chooseProduct = (
    tenant: WorkspaceResolution["tenants"][number],
    product: ProductCode,
  ) => {
    setTenant({ id: tenant.tenantId, name: tenant.name, product });
    router.replace("/home");
  };

  const choosePlatform = () => {
    clearSelection();
    router.replace("/platform");
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      await clearPersistedUserData();
      clearSelection();
      router.replace("/(auth)/login");
    } catch (signOutError) {
      Toast.show({
        type: "error",
        text1: "Couldn't sign out",
        text2:
          signOutError instanceof Error
            ? signOutError.message
            : "Please try again.",
      });
    } finally {
      setSigningOut(false);
    }
  };

  const renderSignOut = () => (
    <Button
      title={signingOut ? "Signing out..." : "Sign out"}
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
          {isLoading ? (
            <View style={styles.status}>
              <ActivityIndicator color={colors.primary} />
              <Text
                disableTranslation
                style={[styles.description, { color: colors.onSurfaceVariant }]}
              >
                Loading available destinations...
              </Text>
            </View>
          ) : error ? (
            <>
              <Text
                disableTranslation
                style={[styles.title, { color: colors.onSurface }]}
              >
                Destinations unavailable
              </Text>
              <Text
                disableTranslation
                style={[styles.description, { color: colors.onSurfaceVariant }]}
              >
                We could not load your available destinations. Check your
                connection and try again.
              </Text>
              <Button
                title="Try again"
                disabled={isFetching}
                onPress={() => void refetch()}
                loading={isFetching}
                style={{
                  ...styles.retryButton,
                  backgroundColor: colors.surface,
                }}
                contentStyle={styles.retryContent}
                textColor={colors.onPrimary}
                labelStyle={styles.retryLabel}
              />
            </>
          ) : resolution?.state === "NO_ACCESS" ? (
            <>
              <Text
                disableTranslation
                style={[styles.title, { color: colors.onSurface }]}
              >
                No workspace access
              </Text>
              <Text
                disableTranslation
                style={[styles.description, { color: colors.onSurfaceVariant }]}
              >
                You are signed in, but no organization, product or
                administrative area is available to you. Contact your
                administrator for access.
              </Text>
              {renderSignOut()}
            </>
          ) : resolution ? (
            <>
              <Text
                disableTranslation
                style={[styles.eyebrow, { color: colors.primary }]}
              >
                YOUR AVAILABLE DESTINATIONS
              </Text>
              <Text
                disableTranslation
                style={[styles.title, { color: colors.onSurface }]}
              >
                Choose where to continue
              </Text>
              <Text
                disableTranslation
                style={[styles.description, { color: colors.onSurfaceVariant }]}
              >
                {resolution.tenants.length
                  ? `Open a product for your organization${resolution.platformAvailable ? " or continue to Platform Administration" : ""}.`
                  : "Continue to Platform Administration."}
              </Text>

              {resolution.platformAvailable && (
                <View
                  style={[styles.group, { borderTopColor: colors.outline }]}
                >
                  <Text
                    disableTranslation
                    style={[styles.groupTitle, { color: colors.onSurface }]}
                  >
                    Administration
                  </Text>
                  <DestinationRow
                    label="Platform Administration"
                    onPress={choosePlatform}
                    colors={colors}
                  />
                </View>
              )}

              {resolution.tenants.map((tenant) => (
                <View
                  key={tenant.tenantId}
                  style={[styles.group, { borderTopColor: colors.outline }]}
                >
                  <Text
                    disableTranslation
                    style={[styles.groupTitle, { color: colors.onSurface }]}
                  >
                    {tenant.name}
                  </Text>
                  <View style={styles.products}>
                    {tenant.products.map((product) => (
                      <View key={product} style={styles.productButton}>
                        <DestinationRow
                          label={product}
                          onPress={() => chooseProduct(tenant, product)}
                          colors={colors}
                        />
                      </View>
                    ))}
                  </View>
                </View>
              ))}

              {renderSignOut()}
            </>
          ) : null}
        </View>

        <Text
          disableTranslation
          style={[styles.footer, { color: colors.onSurfaceVariant }]}
        >
          Organization management with BIQUEDIR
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
  groupTitle: {
    fontSize: scale(12),
    lineHeight: scale(24),
    fontFamily: "PlusJakartaSansSemiBold",
    marginBottom: 10,
  },
  products: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  productButton: {
    flexGrow: 1,
    flexBasis: "45%",
    minWidth: 112,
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
  status: {
    alignItems: "center",
    paddingVertical: 16,
  },
  retryButton: {
    borderRadius: 7,
    marginBottom: 0,
  },
  retryContent: {
    height: 46,
  },
  retryLabel: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  footer: {
    fontSize: scale(12),
    textAlign: "center",
    marginTop: 22,
  },
});
