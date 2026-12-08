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
import { ChevronRight } from "lucide-react-native";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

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
  const returnToMore = Array.isArray(from) ? from[0] === "more" : from === "more";

  if (!product) {
    return <InvalidProduct />;
  }

  return <AvailableOrganizations product={product} returnToMore={returnToMore} />;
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
  const { colors } = useTheme();
  const userId = useUserStore((state) => state.userData.id);
  const setTenant = useTenantStore((state) => state.setTenant);
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["workspace-resolution", userId, product],
    queryFn: () =>
      apiRequest<WorkspaceResolution>("/api/platform/workspace-resolution"),
    retry: false,
    refetchOnMount: "always",
  });
  const tenants =
    data?.tenants.filter((tenant) => tenant.products.includes(product)) ?? [];

  const handleBack = () => {
    if (returnToMore && router.canGoBack()) {
      router.back();
      return;
    }

    router.replace("/contexts");
  };

  const chooseTenant = (tenant: (typeof tenants)[number]) => {
    setTenant({ id: tenant.tenantId, name: tenant.name, product });
    router.replace(product === "EDIR" ? "/edir" : "/home");
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={`${product} ${i18n.t("common.organizations")}`}
        onBackPress={handleBack}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {translateKey(en.edir.edirworkspacetsx.chooseAnOrganization)}
        </Text>
        <Text
          disableTranslation
          style={[styles.description, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(en.app.selectAnOrganizationWhereYouHave)} {product}{" "}
          {translateKey(en.app.access)}
        </Text>

        {isLoading ? (
          <View style={styles.status}>
            <ActivityIndicator color={colors.primary} />
            <Text
              disableTranslation
              style={[styles.description, { color: colors.onSurfaceVariant }]}
            >
              {translateKey(en.app.loadingYourOrganizations)}
            </Text>
          </View>
        ) : error ? (
          <View style={styles.status}>
            <Text
              style={[styles.description, { color: colors.onSurfaceVariant }]}
            >
              {translateKey(
                en.app
                  .weCouldNotLoadYourOrganizationsCheckYourConnectionAndTryAgain,
              )}
            </Text>
            <Button
              title={translateKey(en.common.tryAgain)}
              onPress={() => void refetch()}
              loading={isFetching}
              disabled={isFetching}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          </View>
        ) : tenants.length ? (
          <View
            style={[
              styles.organizationList,
              { borderTopColor: colors.outline },
            ]}
          >
            {tenants.map((tenant) => (
              <Button
                key={tenant.tenantId}
                title={tenant.name}
                onPress={() => chooseTenant(tenant)}
                mode={buttonMode.CONTAINED}
                tranparent
                icon={(props: { color: string; size: number }) => (
                  <ChevronRight {...props} />
                )}
                style={{
                  ...styles.organization,
                  borderColor: colors.outline,
                  backgroundColor: colors.surface,
                }}
                contentStyle={styles.organizationContent}
                textColor={colors.primary}
                labelStyle={styles.organizationLabel}
              />
            ))}
          </View>
        ) : (
          <View style={styles.status}>
            <Text
              disableTranslation
              style={[styles.description, { color: colors.onSurfaceVariant }]}
            >
              {translateKey(en.app.noOrganizationsWith)} {product}{" "}
              {translateKey(en.app.accessAreAvailableToYou)}
            </Text>
            <Button
              title={translateKey(en.app.chooseAnotherProduct)}
              onPress={() => router.replace("/contexts")}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    padding: 24,
    gap: 8,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
    padding: 24,
  },
  eyebrow: {
    fontSize: scale(8),
    letterSpacing: 2,
    fontFamily: "PlusJakartaSansBold",
    marginBottom: 4,
  },
  title: {
    fontSize: scale(18),
    lineHeight: scale(32),
    fontFamily: "PlusJakartaSansBold",
  },
  description: {
    fontSize: scale(12),
    lineHeight: scale(22),
  },
  status: {
    alignItems: "center",
    gap: 12,
    paddingVertical: 24,
  },
  organizationList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 16,
    paddingTop: 16,
    gap: 8,
  },
  organization: {
    borderWidth: 1,
    borderRadius: 8,
    marginBottom: 0,
  },
  organizationContent: {
    height: 48,
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  organizationLabel: {
    flex: 1,
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
