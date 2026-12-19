import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useSignOut } from "@/src/hooks/use-sign-out";
import i18n from "@/i18n";
import { apiRequest } from "@/src/services/api";
import { authClient } from "@/lib/auth/auth-client";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";
import { availableProducts, newestWorkspaceForProduct } from "@/src/utils/workspace-selection";
import type { WorkspaceResolution } from "../../../packages/contracts/src/platform/workspace-resolution";
import type { ProductCode } from "../../../packages/contracts/src/platform/product";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, LogOut } from "lucide-react-native";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useEffect } from "react";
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
  const { handleSignOut, signingOut } = useSignOut();
  const params = useLocalSearchParams<{
    from?: string | string[];
    pushTenantId?: string | string[];
    pushWorkspaceId?: string | string[];
    pushProduct?: string | string[];
  }>();
  const firstParam = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;
  const from = Array.isArray(params.from) ? params.from[0] : params.from;
  const pushTenantId = firstParam(params.pushTenantId);
  const pushWorkspaceId = firstParam(params.pushWorkspaceId);
  const pushProduct = firstParam(params.pushProduct);
  const userId = useUserStore((state) => state.userData.id);
  const clearPersistedUserData = useUserStore(
    (state) => state.clearPersistedUserData,
  );
  const setTenant = useTenantStore((state) => state.setTenant);
  const clearSelection = useTenantStore((state) => state.clearSelection);
  const sessionQuery = useQuery({
    queryKey: ["auth-session", userId],
    queryFn: async () => {
      const session = await authClient.getSession();
      if (__DEV__) {
        console.info("[AUTH DIAGNOSTIC] Better Auth session check", {
          sessionPresent: Boolean(session.data?.user?.id),
          matchesStoredUser: session.data?.user?.id === userId,
        });
      }
      return session;
    },
    enabled: Boolean(userId),
    retry: false,
    staleTime: 60_000,
  });
  const hasMatchingSession = sessionQuery.data?.data?.user?.id === userId;

  const resolutionQuery = useQuery({
    queryKey: ["workspace-resolution", userId],
    queryFn: () =>
      apiRequest<WorkspaceResolution>("/api/platform/workspace-resolution"),
    enabled: Boolean(userId) && hasMatchingSession,
    retry: false,
    staleTime: 60_000,
  });
  const resolution = resolutionQuery.data;
  const products = resolution ? availableProducts(resolution) : [];

  useEffect(() => {
    if (!userId || !sessionQuery.isSuccess || hasMatchingSession) return;
    void clearPersistedUserData();
    clearSelection();
    router.replace("/(auth)/login");
  }, [
    clearPersistedUserData,
    clearSelection,
    hasMatchingSession,
    sessionQuery.isSuccess,
    userId,
  ]);

  const enterWorkspace = (product: ProductCode) => {
    if (from) {
      router.push({
        pathname: "/workspaces/[product]",
        params: { product, from },
      });
      return;
    }
    const selection = resolution
      ? newestWorkspaceForProduct(resolution, product)
      : undefined;
    if (!selection) {
      router.push({
        pathname: "/workspaces/[product]",
        params: { product },
      });
      return;
    }

    setTenant({
      id: selection.tenantId,
      name: selection.workspaceName || selection.tenantName,
      product: selection.product,
      workspaceId: selection.workspaceId,
      audience: selection.audience,
      role: selection.role,
    });
    router.replace(product === "EDIR" ? "/edir" : "/home");
  };

  useEffect(() => {
    if (!hasMatchingSession || !resolution) return;
    if (
      pushTenantId &&
      (pushProduct === "EDIR" || pushProduct === "EQUB")
    ) {
      const selection =
        resolution.workspaces.find(
          (workspace) =>
            workspace.tenantId === pushTenantId &&
            workspace.product === pushProduct &&
            (!pushWorkspaceId || workspace.workspaceId === pushWorkspaceId),
        ) ??
        resolution.workspaces.find(
          (workspace) =>
            workspace.tenantId === pushTenantId &&
            workspace.product === pushProduct,
        );
      if (selection) {
        setTenant({
          id: selection.tenantId,
          name: selection.workspaceName || selection.tenantName,
          product: selection.product,
          workspaceId: selection.workspaceId,
          audience: selection.audience,
          role: selection.role,
        });
        router.replace(selection.product === "EDIR" ? "/edir" : "/home");
        return;
      }
      router.replace(resolution.platformAvailable ? "/platform" : "/contexts");
      return;
    }
    if (from) return;
    if (resolution.platformAvailable) {
      router.replace("/platform");
      return;
    }
    const available = availableProducts(resolution);
    if (available.length !== 1) return;
    const selection = newestWorkspaceForProduct(resolution, available[0]!);
    if (!selection) return;
    setTenant({
      id: selection.tenantId,
      name: selection.workspaceName || selection.tenantName,
      product: selection.product,
      workspaceId: selection.workspaceId,
      audience: selection.audience,
      role: selection.role,
    });
    router.replace(selection.product === "EDIR" ? "/edir" : "/home");
  }, [
    from,
    hasMatchingSession,
    pushProduct,
    pushTenantId,
    pushWorkspaceId,
    resolution,
    setTenant,
  ]);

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
          {from ? (
            <Button
              title={translateKey(en.equb.payout.back, "equb.payout.back")}
              onPress={() => router.back()}
              mode={buttonMode.TEXT}
              tranparent
              textColor={colors.onSurfaceVariant}
              style={styles.backButton}
            />
          ) : null}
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
          {sessionQuery.isLoading || resolutionQuery.isLoading ? (
            <View style={styles.status}>
              <ActivityIndicator color={colors.primary} />
              <Text
                disableTranslation
                style={[styles.description, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.app.loadingYourDestinations)}
              </Text>
            </View>
          ) : sessionQuery.error || resolutionQuery.error ? (
            <View style={styles.status}>
              <Text
                disableTranslation
                style={[styles.description, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.app.couldNotLoadYourDestinations)}
              </Text>
              <Button
                title={translateKey(en.common.tryAgain)}
                onPress={() =>
                  hasMatchingSession
                    ? void resolutionQuery.refetch()
                    : void sessionQuery.refetch()
                }
                loading={
                  sessionQuery.isFetching || resolutionQuery.isFetching
                }
                disabled={
                  sessionQuery.isFetching || resolutionQuery.isFetching
                }
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
              />
            </View>
          ) : products.length ? (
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
              {products.map((product) => {
                const count = resolution
                  ? resolution.workspaces.length
                    ? resolution.workspaces.filter(
                        (workspace) => workspace.product === product,
                      ).length
                    : resolution.tenants.filter((tenant) =>
                        tenant.products.includes(product),
                      ).length
                  : 0;
                return (
                  <View key={product} style={styles.productRow}>
                    <DestinationRow
                      label={product}
                      onPress={() => enterWorkspace(product)}
                      colors={colors}
                    />
                    <Text
                      disableTranslation
                      style={[
                        styles.productDescription,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {translateKey(
                        product === "EQUB"
                          ? en.app.equbProductDescription
                          : en.app.edirProductDescription,
                      )}
                    </Text>
                    <Text
                      disableTranslation
                      style={[
                        styles.productCount,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {i18n.t(translateKey(en.app.workspaceAccessCount), {
                        count,
                      })}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.status}>
              <Text
                disableTranslation
                style={[styles.description, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.app.noWorkspaceAccess)}
              </Text>
            </View>
          )}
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
  backButton: {
    alignSelf: "flex-start",
    marginBottom: 8,
  },
  status: {
    alignItems: "center",
    gap: 12,
    paddingVertical: 20,
  },
  productRow: {
    gap: 4,
  },
  productDescription: {
    fontSize: scale(11),
    lineHeight: scale(16),
    paddingHorizontal: 4,
  },
  productCount: {
    fontSize: scale(10),
    paddingHorizontal: 4,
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
