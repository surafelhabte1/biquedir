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

function parseProduct(
  value: string | string[] | undefined,
): ProductCode | null {
  const product = Array.isArray(value) ? value[0] : value;
  if (product?.toUpperCase() === "EDIR") return "EDIR";
  if (product?.toUpperCase() === "EQUB") return "EQUB";
  return null;
}

export default function ProductWorkspaces() {
  const { product: rawProduct } = useLocalSearchParams<{ product?: string }>();
  const product = parseProduct(rawProduct);

  if (!product) {
    return <InvalidProduct />;
  }

  return <AvailableOrganizations product={product} />;
}

function InvalidProduct() {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title="Workspaces"
        onBackPress={() => router.replace("/contexts")}
      />
      <View style={styles.center}>
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          Product unavailable
        </Text>
        <Button
          title="Choose a product"
          onPress={() => router.replace("/contexts")}
          mode={buttonMode.OUTLINE}
          tranparent
          textColor={colors.primary}
        />
      </View>
    </View>
  );
}

function AvailableOrganizations({ product }: { product: ProductCode }) {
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

  const chooseTenant = (tenant: (typeof tenants)[number]) => {
    setTenant({ id: tenant.tenantId, name: tenant.name, product });
    router.replace(product === "EDIR" ? "/edir" : "/home");
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={`${product} organizations`}
        onBackPress={() => router.replace("/contexts")}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          Choose an organization
        </Text>
        <Text
          disableTranslation
          style={[styles.description, { color: colors.onSurfaceVariant }]}
        >
          Select an organization where you have {product} access.
        </Text>

        {isLoading ? (
          <View style={styles.status}>
            <ActivityIndicator color={colors.primary} />
            <Text
              disableTranslation
              style={[styles.description, { color: colors.onSurfaceVariant }]}
            >
              Loading your organizations...
            </Text>
          </View>
        ) : error ? (
          <View style={styles.status}>
            <Text
              disableTranslation
              style={[styles.description, { color: colors.onSurfaceVariant }]}
            >
              We could not load your organizations. Check your connection and
              try again.
            </Text>
            <Button
              title="Try again"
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
              No organizations with {product} access are available to you.
            </Text>
            <Button
              title="Choose another product"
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
