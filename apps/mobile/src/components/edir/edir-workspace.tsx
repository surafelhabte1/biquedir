import { Index as Header } from "@/src/components/common/header";
import { getWorkspaceHeaderActions } from "@/src/components/common/workspace-header-actions";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useTenantStore } from "@/src/store/tenant.store";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { loadEdirData } from "./data";
import { Overview } from "./overview";
import type { EdirData } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type WorkspaceContent = {
  data: EdirData;
  tenantId: string;
  registerRecordMemberEventAction: (onPress?: () => void) => void;
  registerRecordFinancialEntryAction: (onPress?: () => void) => void;
};

function WorkspaceError({
  isFetching,
  onRetry,
}: {
  isFetching: boolean;
  onRetry: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <Text
        disableTranslation
        style={[styles.sectionTitle, { color: colors.onSurface }]}
      >
        {translateKey(en.edir.edirworkspacetsx.workspaceUnavailable)}
      </Text>
      <Text
        disableTranslation
        style={[styles.body, { color: colors.onSurfaceVariant }]}
      >
        {translateKey(
          en.edir.weCouldNotLoadYourEdirWorkspaceCheckYourConnectionAndTryAgain,
        )}
      </Text>
      <Button
        title={translateKey(en.common.tryAgain)}
        onPress={onRetry}
        loading={isFetching}
        mode={buttonMode.OUTLINE}
        tranparent
        style={styles.retry}
        textColor={colors.primary}
      />
    </View>
  );
}

function NoOrganizationSelected() {
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <Text
        disableTranslation
        style={[styles.body, { color: colors.onSurfaceVariant }]}
      >
        {translateKey(
          en.edir.edirworkspacetsx.selectAnEdirOrganizationToContinue,
        )}
      </Text>
      <Button
        title={translateKey(en.edir.edirworkspacetsx.chooseAnOrganization)}
        onPress={() =>
          router.replace({
            pathname: "/workspaces/[product]",
            params: { product: "EDIR" },
          })
        }
        mode={buttonMode.OUTLINE}
        tranparent
        textColor={colors.primary}
      />
    </View>
  );
}

export function EdirWorkspaceRoute({
  selectedTab,
  title,
  showBackIcon = false,
  hideHeader = false,
  renderContent,
}: {
  selectedTab: string;
  title?: string;
  showBackIcon?: boolean;
  hideHeader?: boolean;
  renderContent: (workspace: WorkspaceContent) => ReactNode;
}) {
  const { colors } = useTheme();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const [recordMemberEventAction, setRecordMemberEventAction] = useState<
    (() => void) | undefined
  >();
  const [recordFinancialEntryAction, setRecordFinancialEntryAction] = useState<
    (() => void) | undefined
  >();
  const registerRecordMemberEventAction = useCallback(
    (onPress?: () => void) => {
      setRecordMemberEventAction(() => onPress);
    },
    [],
  );
  const registerRecordFinancialEntryAction = useCallback(
    (onPress?: () => void) => {
      setRecordFinancialEntryAction(() => onPress);
    },
    [],
  );
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const memberCapacity = data?.members?.capacity;
  const memberLimitReached =
    memberCapacity?.maximum != null &&
    memberCapacity.activeCount >= memberCapacity.maximum;
  const canRegisterMember = Boolean(
    data?.workspace?.status === "ACTIVE" &&
    data.actions?.register &&
    (data.actions.findPerson || data.actions.createPerson) &&
    !memberLimitReached,
  );
  const headerActions = getWorkspaceHeaderActions({
    selectedTab,
    color: colors.onPrimary,
    tenantId,
    onAddMember: canRegisterMember
      ? () => router.push("/edir/add-member")
      : undefined,
    onScheduleMeeting: data?.actions?.manageMeetings
      ? () => router.push("/edir/meeting-form")
      : undefined,
    onRecordMemberEvent: data?.actions?.updateMembers
      ? recordMemberEventAction
      : undefined,
    onRecordFinancialEntry: recordFinancialEntryAction,
    onAddBylaw:
      data?.workspace?.workspaceId && data.actions?.configure
        ? () =>
            router.push({
              pathname: "/edir/bylaw-form",
              params: { mode: "add" },
            })
        : undefined,
  });

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {hideHeader ? null : (
        <Header
          title={title ?? tenant?.name ?? "EDIR"}
          showBackIcon={showBackIcon}
          actions={headerActions}
          workspace={
            !showBackIcon && !title
              ? { name: tenant?.name ?? "EDIR", role: tenant?.role }
              : undefined
          }
        />
      )}
      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.loadingYourEdirWorkspace)}
          </Text>
        </View>
      ) : error ? (
        <WorkspaceError
          isFetching={isFetching}
          onRetry={() => void refetch()}
        />
      ) : data && tenantId ? (
        <View style={styles.content}>
          {renderContent({
            data,
            tenantId,
            registerRecordMemberEventAction,
            registerRecordFinancialEntryAction,
          })}
        </View>
      ) : (
        <NoOrganizationSelected />
      )}
    </View>
  );
}

function HomeFallback() {
  const { colors } = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title="BIQUEDIR"
        showBackIcon={false}
        actions={getWorkspaceHeaderActions({
          selectedTab: "overview",
          color: colors.onPrimary,
        })}
      />
      <View style={styles.center}>
        <Text
          disableTranslation
          style={[styles.sectionTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.edir.edirworkspacetsx.chooseAProductToContinue)}
        </Text>
        <Button
          title={translateKey(en.edir.edirworkspacetsx.chooseProduct)}
          onPress={() => router.replace("/contexts")}
          mode={buttonMode.OUTLINE}
          tranparent
          textColor={colors.primary}
        />
      </View>
    </View>
  );
}

export default function Home() {
  const product = useTenantStore((state) => state.tenant?.product);
  return product === "EDIR" ? (
    <EdirWorkspaceRoute
      selectedTab="overview"
      renderContent={({ data }) => <Overview data={data} />}
    />
  ) : (
    <HomeFallback />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 24,
  },
  sectionTitle: {
    fontSize: scale(20),
    lineHeight: scale(32),
    fontFamily: "PlusJakartaSansBold",
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(22),
  },
  retry: {
    marginBottom: 0,
  },
});
