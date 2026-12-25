import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useSignOut } from "@/src/hooks/use-sign-out";
import i18n from "@/i18n";
import { apiRequest } from "@/src/services/api";
import { authClient } from "@/lib/auth/auth-client";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";
import {
  availableProducts,
  newestWorkspaceForProduct,
} from "@/src/utils/workspace-selection";
import type { WorkspaceResolution } from "../../../packages/contracts/src/platform/workspace-resolution";
import type { ProductCode } from "../../../packages/contracts/src/platform/product";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronRight,
  HeartHandshake,
  LogOut,
  PiggyBank,
} from "lucide-react-native";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Banner, Card, IconTile, Pill } from "@/src/components/ui/design-kit";
import { useEffect } from "react";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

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
    if (pushTenantId && (pushProduct === "EDIR" || pushProduct === "EQUB")) {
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

  const isLoading = sessionQuery.isLoading || resolutionQuery.isLoading;
  const hasError = Boolean(sessionQuery.error || resolutionQuery.error);

  const productDetails = (product: ProductCode) => {
    if (!resolution) return { count: 0, names: [] as string[] };
    const names = resolution.workspaces.length
      ? resolution.workspaces
          .filter((workspace) => workspace.product === product)
          .map((workspace) => workspace.workspaceName || workspace.tenantName)
      : resolution.tenants
          .filter((tenant) => tenant.products.includes(product))
          .map((tenant) => tenant.name);
    return { count: names.length, names };
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.hero,
            { backgroundColor: colors.primary, paddingTop: 20 },
          ]}
        >
          <View style={[styles.blob, { backgroundColor: colors.onPrimary }]} />
          <View style={styles.frame}>
            <View style={styles.heroTop}>
              {from ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={i18n.t(
                    translateKey(en.equb.payout.back, "equb.payout.back"),
                  )}
                  onPress={() => router.back()}
                  style={styles.heroIconButton}
                  hitSlop={6}
                >
                  <ArrowLeft size={scale(20)} color={colors.onPrimary} />
                </Pressable>
              ) : null}
              <View style={styles.brand}>
                <View
                  style={[
                    styles.brandMark,
                    { backgroundColor: colors.onPrimary },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[styles.brandLetter, { color: colors.primary }]}
                  >
                    B
                  </Text>
                </View>
                <Text
                  disableTranslation
                  style={[styles.brandName, { color: colors.onPrimary }]}
                >
                  BIQUEDIR
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={i18n.t(translateKey(en.app.signOut))}
                disabled={signingOut}
                onPress={handleSignOut}
                style={[styles.heroIconButton, signingOut && { opacity: 0.6 }]}
                hitSlop={6}
              >
                {signingOut ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <LogOut size={scale(20)} color={colors.onPrimary} />
                )}
              </Pressable>
            </View>

            <Text
              disableTranslation
              style={[styles.title, { color: colors.onPrimary }]}
            >
              {translateKey(en.edir.edirworkspacetsx.chooseAProduct)}
            </Text>
            <Text
              disableTranslation
              style={[styles.description, { color: colors.onPrimary }]}
            >
              {translateKey(
                en.app.selectEdirOrEqubToSeeTheOrganizationsAvailableToYou,
              )}
            </Text>
          </View>
        </View>

        <View style={[styles.frame, styles.list]}>
          {isLoading ? (
            <Card style={styles.statusCard}>
              <ActivityIndicator color={colors.primary} />
              <Text
                disableTranslation
                style={[styles.statusText, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.app.loadingYourDestinations)}
              </Text>
            </Card>
          ) : hasError ? (
            <Card style={styles.statusCard}>
              <Banner
                tone="danger"
                message={translateKey(en.app.couldNotLoadYourDestinations)}
                style={{ alignSelf: "stretch" }}
              />
              <Button
                title={translateKey(en.common.tryAgain)}
                onPress={() =>
                  hasMatchingSession
                    ? void resolutionQuery.refetch()
                    : void sessionQuery.refetch()
                }
                loading={sessionQuery.isFetching || resolutionQuery.isFetching}
                disabled={sessionQuery.isFetching || resolutionQuery.isFetching}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
                style={styles.retryButton}
              />
            </Card>
          ) : products.length ? (
            products.map((product) => {
              const { count, names } = productDetails(product);
              const isEdir = product === "EDIR";
              return (
                <Card
                  key={product}
                  onPress={() => enterWorkspace(product)}
                  accessibilityLabel={product}
                  style={styles.productCard}
                >
                  <View style={styles.productMain}>
                    <IconTile
                      icon={isEdir ? HeartHandshake : PiggyBank}
                      tone={isEdir ? "primary" : "neutral"}
                      size={scale(52)}
                    />
                    <View style={styles.productText}>
                      <Text
                        disableTranslation
                        style={[
                          styles.productName,
                          { color: colors.onSurface },
                        ]}
                      >
                        {product}
                      </Text>
                      <Text
                        disableTranslation
                        style={[
                          styles.productDescription,
                          { color: colors.onSurfaceVariant },
                        ]}
                      >
                        {translateKey(
                          isEdir
                            ? en.app.edirProductDescription
                            : en.app.equbProductDescription,
                        )}
                      </Text>
                    </View>
                    <ChevronRight
                      size={scale(20)}
                      color={colors.onSurfaceVariant}
                    />
                  </View>
                  <View
                    style={[
                      styles.productFooter,
                      { borderTopColor: colors.outlineVariant },
                    ]}
                  >
                    <Pill
                      label={i18n.t(translateKey(en.app.workspaceAccessCount), {
                        count,
                      })}
                      tone="primary"
                    />
                    {names.length ? (
                      <Text
                        disableTranslation
                        numberOfLines={1}
                        style={[
                          styles.productNames,
                          { color: colors.onSurfaceVariant },
                        ]}
                      >
                        {names.join(" · ")}
                      </Text>
                    ) : null}
                  </View>
                </Card>
              );
            })
          ) : (
            <Card style={styles.statusCard}>
              <Text
                disableTranslation
                style={[styles.statusText, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.app.noWorkspaceAccess)}
              </Text>
            </Card>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 32,
  },
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 96,
    overflow: "hidden",
  },
  blob: {
    position: "absolute",
    right: -70,
    top: -60,
    width: 240,
    height: 240,
    borderRadius: 120,
    opacity: 0.08,
  },
  frame: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  heroIconButton: {
    width: scale(40),
    height: scale(40),
    borderRadius: scale(20),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  brand: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandMark: {
    width: scale(38),
    height: scale(38),
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  brandLetter: {
    fontSize: scale(19),
    fontFamily: "PlusJakartaSansBold",
  },
  brandName: {
    fontSize: scale(15),
    letterSpacing: 2,
    fontFamily: "PlusJakartaSansBold",
  },
  title: {
    fontSize: scale(24),
    lineHeight: scale(31),
    letterSpacing: -0.4,
    fontFamily: "PlusJakartaSansBold",
    marginTop: 28,
  },
  description: {
    fontSize: scale(13),
    lineHeight: scale(19),
    marginTop: 8,
    opacity: 0.86,
  },
  list: {
    marginTop: -44,
    paddingHorizontal: 16,
    gap: 14,
  },
  productCard: {
    padding: 18,
  },
  productMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  productText: {
    flex: 1,
    gap: 4,
  },
  productName: {
    fontSize: scale(18),
    fontFamily: "PlusJakartaSansBold",
  },
  productDescription: {
    fontSize: scale(12),
    lineHeight: scale(17),
  },
  productFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderTopWidth: 1,
    marginTop: 16,
    paddingTop: 14,
  },
  productNames: {
    flex: 1,
    textAlign: "right",
    fontSize: scale(12),
  },
  statusCard: {
    alignItems: "center",
    gap: 12,
    padding: 22,
  },
  statusText: {
    fontSize: scale(12.5),
    lineHeight: scale(19),
    textAlign: "center",
  },
  retryButton: {
    alignSelf: "stretch",
    marginTop: 0,
    marginBottom: 0,
  },
});
