import FlatList from "@/src/components/common/flat-list";
import { StaticSelect } from "@/src/components/common/static-select";
import { Text } from "@/src/components/ui/text";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ActivityIndicator, Button } from "react-native-paper";
import { StyleSheet, View } from "react-native";
import { loadGovernanceData } from "../data";
import {
  GovernanceSection,
  type GovernanceSectionData,
} from "./governance-section";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

const governanceActions = [
  { value: "decision", label: translateKey(en.edir.governance.recordDecision) },
  { value: "committee", label: translateKey(en.edir.governance.addCommittee) },
  { value: "office", label: translateKey(en.edir.governance.appointOfficeHolder) },
];

export function Governance({
  tenantId,
  workspaceId,
  canManage,
}: {
  tenantId: string;
  workspaceId: string;
  canManage: boolean;
}) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["edir-governance", tenantId, workspaceId],
    queryFn: () => loadGovernanceData(tenantId, workspaceId),
    retry: false,
  });

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }
  if (isError || !data) {
    return (
      <View style={styles.center}>
        <Text disableTranslation>
          {error instanceof Error
            ? error.message
            : translateKey(en.edir.governance.governanceRecordsCouldNotBeLoaded)}
        </Text>
        <Button mode="outlined" onPress={() => void refetch()}>
          {i18n.t(translateKey(en.common.tryAgain))}</Button>
      </View>
    );
  }

  const sections: GovernanceSectionData[] = [
    { kind: "decisions", data: data.decisions },
    { kind: "committees", data: data.committees },
    { kind: "officeHolders", data: data.officeHolders },
  ];

  return (
    <FlatList<GovernanceSectionData>
      data={sections}
      alternateRowStyle={false}
      keyExtractor={(section) => section.kind}
      emptyDataTitle={translateKey(en.edir.governance.noGovernanceRecordsAreAvailable)}
      contentContainerStyle={styles.listContent}
      header={
        <View style={styles.heading}>
          <Text disableTranslation variant="titleLarge">
            {translateKey(en.edir.governance.governance, "edir.governance.governance")}
          </Text>
          {canManage ? (
            <View style={styles.actionPicker}>
              <StaticSelect
                label={translateKey(en.edir.governance.manageGovernance)}
                placeholder={translateKey(en.edir.governance.addRecord)}
                value=""
                options={governanceActions}
                onChangeText={(form) => {
                  if (
                    form === "decision" ||
                    form === "committee" ||
                    form === "office"
                  ) {
                    router.push({
                      pathname: "/edir/governance-form",
                      params: { form },
                    });
                  }
                }}
              />
            </View>
          ) : null}
        </View>
      }
      renderItem={({ item }) => (
        <GovernanceSection
          section={item}
          tenantId={tenantId}
          workspaceId={workspaceId}
          canManage={canManage}
        />
      )}
    />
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
  listContent: { padding: 16, paddingBottom: 24 },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    gap: 8,
  },
  actionPicker: { width: 185 },
});
