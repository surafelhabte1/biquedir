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
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type FormKind = "decision" | "committee" | "office";

export function GovernanceFormScreen() {
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const { form, committeeId, assignmentId } = useLocalSearchParams<{
    form: string;
    committeeId?: string;
    assignmentId?: string;
  }>();
  const { data, isLoading, error } = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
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
        <Header title={translateKey(en.edir.governance.governance, "edir.governance.governance")} />
        <View style={styles.center}>
          <Text disableTranslation>
            {!tenantId
              ? translateKey(en.edir.governance.selectAnEdirOrganizationToManageGovernance)
              : !data?.actions?.manageGovernance
                ? translateKey(en.edir.governance.youDoNotHavePermissionToManageGovernance)
                : error instanceof Error
                  ? error.message
                  : translateKey(en.edir.governance.theEdirWorkspaceCouldNotBeLoaded)}
          </Text>
          <Text disableTranslation onPress={() => router.back()}>
            {translateKey(en.edir.governance.returnToGovernance)}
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
      <GovernanceCommitteeForm
        tenantId={tenantId}
        workspaceId={workspaceId}
        committeeId={committeeId}
      />
    );
  }
  if (kind === "office") {
    return (
      <GovernanceOfficeForm
        tenantId={tenantId}
        workspaceId={workspaceId}
        canReadMembers={data.actions.readMembers}
        canReadGovernance={data.actions.readGovernance}
        assignmentId={assignmentId}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <Header title={translateKey(en.edir.governance.governance, "edir.governance.governance")} />
      <View style={styles.center}>
        <Text disableTranslation>{translateKey(
          en.edir.governance.chooseAValidGovernanceForm,
        )}</Text>
        <Text disableTranslation onPress={() => router.back()}>
          {translateKey(en.edir.governance.returnToGovernance)}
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
