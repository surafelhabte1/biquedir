import { Index as Header } from "@/src/components/common/header";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";
import type { ProductCode } from "../../../../packages/contracts/src/platform/product";
import type { WorkspaceResolution } from "../../../../packages/contracts/src/platform/workspace-resolution";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, ChevronRight } from "lucide-react-native";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import {
  Banner,
  Card,
  Pill,
  SearchField,
  toneColors,
  type Tone,
} from "@/src/components/ui/design-kit";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import { workspaceOptions } from "@/src/utils/workspace-selection";
import { useCallback, useEffect, useMemo, useState } from "react";

function parseProduct(
  value: string | string[] | undefined,
): ProductCode | null {
  const product = Array.isArray(value) ? value[0] : value;
  if (product?.toUpperCase() === "EDIR") return "EDIR";
  if (product?.toUpperCase() === "EQUB") return "EQUB";
  return null;
}

export default function ProductWorkspaces() {
  const { product: rawProduct, from } = useLocalSearchParams<{
    product?: string;
    from?: string;
  }>();
  const product = parseProduct(rawProduct);
  const returnToMore = Array.isArray(from)
    ? from[0] === "more"
    : from === "more";

  if (!product) {
    return <InvalidProduct />;
  }

  return (
    <AvailableOrganizations product={product} returnToMore={returnToMore} />
  );
}

function InvalidProduct() {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={translateKey(en.app.workspaces)}
        onBackPress={() => router.replace("/contexts")}
      />
      <View style={styles.center}>
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {translateKey(en.app.productUnavailable)}
        </Text>
        <Button
          title={translateKey(en.edir.edirworkspacetsx.chooseAProduct)}
          onPress={() => router.replace("/contexts")}
          mode={buttonMode.OUTLINE}
          tranparent
          textColor={colors.primary}
        />
      </View>
    </View>
  );
}

function AvailableOrganizations({
  product,
  returnToMore,
}: {
  product: ProductCode;
  returnToMore: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const userId = useUserStore((state) => state.userData.id);
  const setTenant = useTenantStore((state) => state.setTenant);
  const [search, setSearch] = useState("");
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["workspace-resolution", userId],
    queryFn: () =>
      apiRequest<WorkspaceResolution>("/api/platform/workspace-resolution"),
    retry: false,
    refetchOnMount: "always",
  });
  const choices = useMemo(
    () => (data ? workspaceOptions(data, product) : []),
    [data, product],
  );
  const chooseWorkspace = useCallback(
    (selection: (typeof choices)[number]) => {
      setTenant({
        id: selection.tenantId,
        name: selection.workspaceName || selection.tenantName,
        product: selection.product,
        workspaceId: selection.workspaceId,
        audience: selection.audience,
        role: selection.role,
      });
      router.replace(product === "EDIR" ? "/edir" : "/home");
    },
    [product, setTenant],
  );
  useEffect(() => {
    if (!isLoading && !error && !returnToMore && choices.length === 1) {
      chooseWorkspace(choices[0]!);
    }
  }, [choices, chooseWorkspace, error, isLoading, returnToMore]);
  const query = search.trim().toLocaleLowerCase();
  const visibleChoices = choices.filter(
    (choice) =>
      !query ||
      choice.workspaceName.toLocaleLowerCase().includes(query) ||
      choice.tenantName.toLocaleLowerCase().includes(query),
  );

  const handleBack = () => {
    if (returnToMore && router.canGoBack()) {
      router.back();
      return;
    }

    router.replace("/contexts");
  };

  const showSearch = !isLoading && !error && choices.length > 0;
  const tileTones: Tone[] = ["primary", "success", "warning", "neutral"];
  const initials = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]!.toLocaleUpperCase())
      .join("") || "?";
  const roleLabel = (role: string) =>
    role
      .toLocaleLowerCase()
      .split("_")
      .map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1))
      .join(" ");

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={[
            styles.hero,
            {
              backgroundColor: colors.primary,
              paddingTop: 16,
              paddingBottom: showSearch ? 24 : 96,
            },
          ]}
        >
          <View style={[styles.blob, { backgroundColor: colors.onPrimary }]} />
          <View style={styles.frame}>
            <View style={styles.heroTop}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={i18n.t(
                  translateKey(en.equb.payout.back, "equb.payout.back"),
                )}
                onPress={handleBack}
                style={styles.backButton}
                android_ripple={{
                  color: "rgba(255, 255, 255, 0.2)",
                  borderless: true,
                }}
                hitSlop={6}
              >
                <ArrowLeft size={22} color={colors.onPrimary} />
              </Pressable>
              <View style={{ flex: 1 }} />
              <View style={{ alignSelf: "center" }}>
                <Pill label={product} onHero />
              </View>
            </View>

            <Text
              disableTranslation
              style={[styles.heroDescription, { color: colors.onPrimary }]}
            >
              {`${i18n.t(translateKey(en.app.selectAnOrganizationWhereYouHave))} ${product} ${i18n.t(translateKey(en.app.access))}`}
            </Text>
            {showSearch ? (
              <SearchField
                value={search}
                onChangeText={setSearch}
                placeholder={translateKey(en.app.searchOrganizations)}
                style={styles.search}
              />
            ) : null}
          </View>
        </View>

        <View
          style={[styles.frame, styles.list, showSearch && { marginTop: 18 }]}
        >
          {isLoading ? (
            <Card style={styles.statusCard}>
              <ActivityIndicator color={colors.primary} />
              <Text
                disableTranslation
                style={[styles.statusText, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.app.loadingYourOrganizations)}
              </Text>
            </Card>
          ) : error ? (
            <Card style={styles.statusCard}>
              <Banner
                tone="danger"
                message={translateKey(
                  en.app
                    .weCouldNotLoadYourOrganizationsCheckYourConnectionAndTryAgain,
                )}
                style={{ alignSelf: "stretch" }}
              />
              <Button
                title={translateKey(en.common.tryAgain)}
                onPress={() => void refetch()}
                loading={isFetching}
                disabled={isFetching}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
                style={styles.statusButton}
              />
            </Card>
          ) : choices.length ? (
            <>
              <Text
                disableTranslation
                style={[styles.resultCount, { color: colors.onSurfaceVariant }]}
              >
                {i18n.t(translateKey(en.app.workspaceAccessCount), {
                  count: visibleChoices.length,
                })}
              </Text>
              {visibleChoices.length ? (
                visibleChoices.map((choice, index) => {
                  const name = choice.workspaceName || choice.tenantName;
                  const meta =
                    choice.workspaceName &&
                    choice.workspaceName !== choice.tenantName
                      ? choice.tenantName
                      : undefined;
                  return (
                    <Card
                      key={`${choice.tenantId}:${choice.product}:${choice.workspaceId ?? ""}`}
                      onPress={() => chooseWorkspace(choice)}
                      accessibilityLabel={name}
                      style={styles.orgCard}
                    >
                      <View
                        style={[
                          styles.orgTile,
                          {
                            backgroundColor: toneColors(
                              theme,
                              tileTones[index % tileTones.length]!,
                            ).bg,
                          },
                        ]}
                      >
                        <Text
                          disableTranslation
                          style={[
                            styles.orgInitials,
                            {
                              color: toneColors(
                                theme,
                                tileTones[index % tileTones.length]!,
                              ).fg,
                            },
                          ]}
                        >
                          {initials(name)}
                        </Text>
                      </View>
                      <View style={styles.orgText}>
                        <Text
                          disableTranslation
                          numberOfLines={1}
                          style={[styles.orgName, { color: colors.onSurface }]}
                        >
                          {name}
                        </Text>
                        {meta ? (
                          <Text
                            disableTranslation
                            numberOfLines={1}
                            style={[
                              styles.orgMeta,
                              { color: colors.onSurfaceVariant },
                            ]}
                          >
                            {meta}
                          </Text>
                        ) : null}
                        <View style={styles.orgPill}>
                          <Pill
                            label={roleLabel(choice.role)}
                            tone={
                              choice.role.toUpperCase() === "MEMBER"
                                ? "neutral"
                                : "primary"
                            }
                          />
                        </View>
                      </View>
                      <ChevronRight
                        size={scale(20)}
                        color={colors.onSurfaceVariant}
                      />
                    </Card>
                  );
                })
              ) : (
                <Card style={styles.statusCard}>
                  <Text
                    disableTranslation
                    style={[
                      styles.statusText,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {translateKey(en.app.noMatchingOrganizations)}
                  </Text>
                </Card>
              )}
            </>
          ) : (
            <Card style={styles.statusCard}>
              <Text
                disableTranslation
                style={[styles.statusText, { color: colors.onSurfaceVariant }]}
              >
                {`${i18n.t(translateKey(en.app.noOrganizationsWith))} ${product} ${i18n.t(translateKey(en.app.accessAreAvailableToYou))}`}
              </Text>
              <Button
                title={translateKey(en.app.chooseAnotherProduct)}
                onPress={() => router.replace("/contexts")}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
                style={styles.statusButton}
              />
            </Card>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
    padding: 24,
  },
  title: {
    fontSize: scale(18),
    lineHeight: scale(32),
    fontFamily: "PlusJakartaSansBold",
  },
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
  backButton: {
    width: 40,
    height: 40,
    marginLeft: -8,
    alignItems: "center",
    justifyContent: "center",
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  heroDescription: {
    fontSize: scale(13),
    lineHeight: scale(19),
    marginTop: 18,
    opacity: 0.86,
  },
  list: {
    marginTop: -44,
    paddingHorizontal: 16,
    gap: 8,
  },
  search: {
    marginTop: 18,
    borderWidth: 0,
  },
  resultCount: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    marginTop: 6,
    paddingHorizontal: 4,
  },
  orgCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  orgTile: {
    width: scale(40),
    height: scale(40),
    borderRadius: scale(12),
    alignItems: "center",
    justifyContent: "center",
  },
  orgInitials: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  orgText: {
    flex: 1,
    gap: 1,
  },
  orgName: {
    fontSize: scale(13.5),
    fontFamily: "PlusJakartaSansBold",
  },
  orgMeta: {
    fontSize: scale(11),
  },
  orgPill: {
    flexDirection: "row",
    marginTop: 3,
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
  statusButton: {
    alignSelf: "stretch",
    marginTop: 0,
    marginBottom: 0,
  },
});
