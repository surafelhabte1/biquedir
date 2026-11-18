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

const governanceActions = [
  { value: "decision", label: "Record decision" },
  { value: "committee", label: "Add committee" },
  { value: "office", label: "Appoint office holder" },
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
            : "Governance records could not be loaded."}
        </Text>
        <Button mode="outlined" onPress={() => void refetch()}>
          Try again
        </Button>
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
      emptyDataTitle="No governance records are available."
      contentContainerStyle={styles.listContent}
      header={
        <View style={styles.heading}>
          <Text disableTranslation variant="titleLarge">
            Governance
          </Text>
          {canManage ? (
            <View style={styles.actionPicker}>
              <StaticSelect
                label="Manage governance"
                placeholder="Add record"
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
