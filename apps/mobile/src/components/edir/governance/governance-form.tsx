import { Index as Header } from "@/src/components/common/header";
import { Text } from "@/src/components/ui/text";
import { useTenantStore } from "@/src/store/tenant.store";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator } from "react-native-paper";
import { StyleSheet, View } from "react-native";
import { loadEdirData } from "../data";
import { GovernanceCommitteeForm } from "./governance-committee-form";
import { GovernanceDecisionForm } from "./governance-decision-form";
import { GovernanceOfficeForm } from "./governance-office-form";

type FormKind = "decision" | "committee" | "office";

export function GovernanceFormScreen() {
  const tenantId = useTenantStore((state) => state.tenant?.id);
  const { form } = useLocalSearchParams<{ form: string }>();
  const { data, isLoading, error } = useQuery({
    queryKey: ["edir-workspace", tenantId],
    queryFn: () => loadEdirData(tenantId!),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspaceId = data?.workspace?.workspaceId;

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!tenantId || error || !workspaceId || !data?.actions?.manageGovernance) {
    return (
      <View style={styles.screen}>
        <Header title="Governance" />
        <View style={styles.center}>
          <Text disableTranslation>
            {!tenantId
              ? "Select an EDIR organization to manage governance."
              : !data?.actions?.manageGovernance
                ? "You do not have permission to manage governance."
                : error instanceof Error
                  ? error.message
                  : "The EDIR workspace could not be loaded."}
          </Text>
          <Text disableTranslation onPress={() => router.back()}>
            Return to governance
          </Text>
        </View>
      </View>
    );
  }

  const kind: FormKind | null =
    form === "decision" || form === "committee" || form === "office"
      ? form
      : null;

  if (kind === "decision") {
    return (
      <GovernanceDecisionForm
        tenantId={tenantId}
        workspaceId={workspaceId}
        canReadMeetings={data.actions.readMeetings}
      />
    );
  }
  if (kind === "committee") {
    return (
      <GovernanceCommitteeForm tenantId={tenantId} workspaceId={workspaceId} />
    );
  }
  if (kind === "office") {
    return (
      <GovernanceOfficeForm
        tenantId={tenantId}
        workspaceId={workspaceId}
        canReadMembers={data.actions.readMembers}
        canReadGovernance={data.actions.readGovernance}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <Header title="Governance" />
      <View style={styles.center}>
        <Text disableTranslation>Choose a valid governance form.</Text>
        <Text disableTranslation onPress={() => router.back()}>
          Return to governance
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 24,
  },
});
