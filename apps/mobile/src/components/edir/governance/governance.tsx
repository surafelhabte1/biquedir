import { Text } from "@/src/components/ui/text";
import { Index as Loading } from "@/src/components/common/loading";
import { useQuery } from "@tanstack/react-query";
import { Button, useTheme } from "react-native-paper";
import { StyleSheet, View } from "react-native";
import { loadGovernanceData } from "../data";
import { GovernanceRecordList } from "./governance-record-list";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import { TabScreen, Tabs, TabsProvider } from "react-native-paper-tabs";

export function Governance({
  tenantId,
  workspaceId,
  canManage,
  canReadMembers,
  canReadGovernance,
}: {
  tenantId: string;
  workspaceId: string;
  canManage: boolean;
  canReadMembers: boolean;
  canReadGovernance: boolean;
}) {
  const { colors } = useTheme();
  const { data, isLoading, isRefetching, isError, error, refetch } = useQuery({
    queryKey: ["edir-governance", tenantId, workspaceId],
    queryFn: () => loadGovernanceData(tenantId, workspaceId),
    retry: false,
  });

  if (isLoading) {
    return (
      <Loading
        className="flex-1"
        showLoadingSpin
        loadingText={translateKey(en.common.loading)}
        spinnerSize="large"
      />
    );
  }
  if (isError || !data) {
    return (
      <View style={styles.center}>
        <Text disableTranslation>
          {error instanceof Error
            ? error.message
            : translateKey(
                en.edir.governance.governanceRecordsCouldNotBeLoaded,
              )}
        </Text>
        <Button mode="outlined" onPress={() => void refetch()}>
          {i18n.t(translateKey(en.common.tryAgain))}
        </Button>
      </View>
    );
  }

  return (
    <TabsProvider defaultIndex={0}>
      <Tabs
        uppercase={false}
        style={{
          backgroundColor: colors.surfaceVariant,
          borderRadius: 12,
          overflow: "hidden",
        }}
        tabHeaderStyle={{ marginHorizontal: 16, marginTop: 12 }}
        tabLabelStyle={{ letterSpacing: 0 }}
        mode="fixed"
      >
        <TabScreen
          label={i18n.t(translateKey(en.edir.governance.committeesTitle))}
        >
          <View style={styles.tabContent}>
            <GovernanceRecordList
              kind="committees"
              committees={data.committees}
              officeHolders={[]}
              tenantId={tenantId}
              workspaceId={workspaceId}
              canManage={canManage}
              canReadMembers={canReadMembers}
              canReadGovernance={canReadGovernance}
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
            />
          </View>
        </TabScreen>
        <TabScreen
          label={i18n.t(translateKey(en.edir.governance.officeHolders))}
        >
          <View style={styles.tabContent}>
            <GovernanceRecordList
              kind="officeHolders"
              committees={[]}
              officeHolders={data.officeHolders}
              tenantId={tenantId}
              workspaceId={workspaceId}
              canManage={canManage}
              canReadMembers={canReadMembers}
              canReadGovernance={canReadGovernance}
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
            />
          </View>
        </TabScreen>
      </Tabs>
    </TabsProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 24,
  },
  tabContent: { flex: 1 },
});
