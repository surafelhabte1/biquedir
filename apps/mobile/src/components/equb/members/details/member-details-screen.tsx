import {
  SettingsCard,
  SettingsRow,
} from "@/src/components/edir/amount-settings/settings-card";
import Button, { buttonMode } from "@/src/components/ui/button";
import { RefreshControl, ScrollView, StyleSheet } from "react-native";
import { useTheme } from "react-native-paper";
import { formatStatus, LoadingWorkspace, WorkspaceMessage } from "../../workspace-shared";
import { useContributionHistory, useParticipant } from "../members-data";
import {
  formatAmount,
  formatShare,
  positionsLabel,
  savingLabel,
  type EqubCycle,
  type MembersScope,
} from "../types";
import { ContributionHistory } from "./contribution-history";

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-ET", { year: "numeric", month: "short", day: "numeric" });

export function MemberDetailsScreen({
  scope,
  cycle,
  participationId,
  canReadPersons,
}: {
  scope: MembersScope;
  cycle: EqubCycle;
  participationId: string;
  canReadPersons: boolean;
}) {
  const { colors } = useTheme();
  const member = useParticipant(scope, participationId);
  const history = useContributionHistory(scope, participationId);

  if (member.isLoading) return <LoadingWorkspace />;
  if (member.error || !member.data) {
    return (
      <WorkspaceMessage
        title="Member unavailable"
        description="We could not load this member. Check your connection and try again."
        action={
          <Button
            title="Try again"
            onPress={() => void member.refetch()}
            loading={member.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  }

  const row = member.data;
  const currency = row.currency ?? cycle.snapshot.rules.currency;
  const restricted = (missing: string) => (canReadPersons ? missing : "Restricted");
  const profile: { label: string; value: string; muted?: boolean }[] = [
    { label: "Full name", value: row.personName ?? restricted("Name unavailable"), muted: !row.personName },
    { label: "Phone", value: row.phone ?? restricted("Not provided"), muted: !row.phone },
    ...(row.alternatePhone ? [{ label: "Additional phone", value: row.alternatePhone }] : []),
    ...(row.identityType ? [{ label: row.identityType, value: row.identityValue ?? "" }] : []),
    { label: "Role", value: row.role ?? "Member" },
    { label: "Status", value: formatStatus(row.currentStatus) },
    { label: "Enrolled", value: row.joinedAt ? formatDate(row.joinedAt) : "Unavailable", muted: !row.joinedAt },
  ];
  const saving: { label: string; value: string; muted?: boolean }[] = [
    { label: "Positions", value: positionsLabel(row) },
    { label: "Saving per round", value: savingLabel(row, cycle) },
    { label: "Share of position", value: formatShare(row.contributionFraction ?? 1) },
    ...(row.shareHolders ?? []).map((holder) => ({
      label: `Share holder · ${holder.personName ?? "Share holder"}`,
      value: formatShare(Number(holder.contributionFraction)),
    })),
    { label: "Winning round", value: row.turnNo ? `Round ${row.turnNo}` : "Not assigned", muted: !row.turnNo },
    { label: "Payout status", value: formatStatus(row.payoutStatus ?? "NOT_SCHEDULED") },
  ];
  const money = [
    { label: "Expected contributions", value: formatAmount(row.expectedContributions, currency) },
    { label: "Recorded contributions", value: formatAmount(row.recordedContributions, currency) },
    { label: "Outstanding", value: formatAmount(row.outstandingAmount, currency) },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={member.isRefetching}
          onRefresh={() => {
            void member.refetch();
            void history.refetch();
          }}
        />
      }
    >
      <SettingsCard title={row.personName ?? "Member"} description="Profile in this organization.">
        {profile.map((item) => (
          <SettingsRow key={item.label} label={item.label} value={item.value} muted={item.muted} />
        ))}
      </SettingsCard>
      <SettingsCard title="Saving and positions">
        {saving.map((item) => (
          <SettingsRow key={item.label} label={item.label} value={item.value} muted={item.muted} />
        ))}
      </SettingsCard>
      <SettingsCard title="Contributions">
        {money.map((item) => (
          <SettingsRow key={item.label} label={item.label} value={item.value} />
        ))}
      </SettingsCard>
      <ContributionHistory items={history.data} loading={history.isLoading} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32, gap: 12 },
});
