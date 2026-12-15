import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import { useUserStore } from "@/src/store/auth.store";
import { Text } from "@/src/components/ui/text";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Index as Header } from "@/src/components/common/header";
import type { WorkspaceResolution } from "../../../../../packages/contracts/src/platform/workspace-resolution";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { ReactNode } from "react";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import type {
  SubscriptionProduct,
  SubscriptionScope,
} from "./types";

function messageForProduct(product?: string) {
  return product === "EDIR" ? "/edir" : "/home";
}

function SubscriptionAccessMessage({
  description,
  onRetry,
  loading = false,
  product,
}: {
  description: string;
  onRetry?: () => void;
  loading?: boolean;
  product?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={translateKey(en.subscription.title)}
        onBackPress={() => router.replace(messageForProduct(product))}
      />
      <View style={styles.center}>
        {loading ? <ActivityIndicator color={colors.primary} /> : null}
        <Text
          style={[
            styles.message,
            { color: colors.onSurfaceVariant },
          ]}
        >
          {description}
        </Text>
        {onRetry ? (
          <Button
            title={translateKey(en.subscription.retry)}
            onPress={onRetry}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        ) : null}
        <Button
          title={translateKey(en.subscription.goToWorkspace)}
          onPress={() => router.replace(messageForProduct(product))}
          mode={buttonMode.TEXT}
          tranparent
          textColor={colors.primary}
        />
      </View>
    </View>
  );
}

export function SubscriptionRouteAccess({
  requestedWorkspaceId,
  children,
}: {
  requestedWorkspaceId?: string;
  children: (scope: SubscriptionScope) => ReactNode;
}) {
  const tenant = useTenantStore((state) => state.tenant);
  const isHydrated = useTenantStore((state) => state.isHydrated);
  const tenantId = tenant?.id;
  const product = tenant?.product;
  const workspaceId = requestedWorkspaceId ?? tenant?.workspaceId;
  const access = useSubscriptionChairperson(
    tenantId,
    product === "EDIR" || product === "EQUB" ? product : undefined,
    workspaceId,
    isHydrated,
  );

  if (
    !isHydrated ||
    access.query.isLoading ||
    access.query.isFetching
  ) {
    return (
      <SubscriptionAccessMessage
        description={translateKey(en.subscription.loading)}
        loading
        product={product}
      />
    );
  }

  if (product !== "EDIR" && product !== "EQUB") {
    return (
      <SubscriptionAccessMessage
        description={translateKey(en.subscription.contextUnavailable)}
        product={product}
      />
    );
  }

  if (access.query.error) {
    return (
      <SubscriptionAccessMessage
        description={translateKey(en.subscription.couldNotVerifyAccess)}
        onRetry={() => void access.query.refetch()}
        product={product}
      />
    );
  }

  if (!tenantId || !workspaceId || !access.isChairperson) {
    return (
      <SubscriptionAccessMessage
        description={translateKey(en.subscription.accessDenied)}
        product={product}
      />
    );
  }

  return children({
    tenantId,
    product,
    workspaceId,
  });
}

export function useSubscriptionChairperson(
  tenantId?: string,
  product?: SubscriptionProduct,
  workspaceId?: string,
  isHydrated = true,
) {
  const userId = useUserStore((state) => state.userData.id);
  const query = useQuery({
    queryKey: ["workspace-resolution", userId],
    queryFn: () =>
      apiRequest<WorkspaceResolution>("/api/platform/workspace-resolution", {
        suppressGlobalErrorToast: true,
      }),
    enabled: Boolean(
      isHydrated && userId && tenantId && product && workspaceId,
    ),
    retry: false,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const role = query.data?.workspaces.find(
    (workspace) =>
      workspace.tenantId === tenantId &&
      workspace.product === product &&
      workspace.workspaceId === workspaceId,
  )?.role;
  return {
    query,
    isChairperson: !query.isFetching && !query.error && role === "CHAIRPERSON",
  };
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  message: {
    fontSize: scale(13),
    lineHeight: scale(20),
    textAlign: "center",
  },
});
