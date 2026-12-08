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
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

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
        title={translateKey(en.equb.members.memberUnavailable)}
        description={translateKey(en.equb.members.weCouldNotLoadThisMemberCheckYourConnectionAndTryAgain)}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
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
    { label: translateKey(en.equb.members.fullName), value: row.personName ?? restricted("Name unavailable"), muted: !row.personName },
    { label: translateKey(en.common.phone), value: row.phone ?? restricted("Not provided"), muted: !row.phone },
    ...(row.alternatePhone ? [{ label: translateKey(en.equb.members.additionalPhone), value: row.alternatePhone }] : []),
    ...(row.identityType ? [{ label: row.identityType, value: row.identityValue ?? "" }] : []),
    { label: translateKey(en.common.role), value: row.role ?? "Member" },
    { label: translateKey(en.edir.member.status, "edir.member.status"), value: formatStatus(row.currentStatus) },
    { label: translateKey(en.equb.members.enrolled), value: row.joinedAt ? formatDate(row.joinedAt) : "Unavailable", muted: !row.joinedAt },
  ];
  const saving: { label: string; value: string; muted?: boolean }[] = [
    { label: translateKey(en.equb.members.positions, "equb.members.positions"), value: positionsLabel(row) },
    { label: translateKey(en.equb.historyscreentsx.savingPerRound), value: savingLabel(row, cycle) },
    { label: translateKey(en.equb.members.shareOfPosition), value: formatShare(row.contributionFraction ?? 1) },
    ...(row.shareHolders ?? []).map((holder) => ({
      label: `Share holder · ${holder.personName ?? "Share holder"}`,
      value: formatShare(Number(holder.contributionFraction)),
    })),
    { label: translateKey(en.equb.members.winningRound), value: row.turnNo ? `Round ${row.turnNo}` : "Not assigned", muted: !row.turnNo },
    { label: translateKey(en.equb.members.payoutStatus), value: formatStatus(row.payoutStatus ?? "NOT_SCHEDULED") },
  ];
  const money = [
    { label: translateKey(en.equb.members.expectedContributions), value: formatAmount(row.expectedContributions, currency) },
    { label: translateKey(en.equb.members.recordedContributions), value: formatAmount(row.recordedContributions, currency) },
    { label: translateKey(en.equb.collection.outstanding, "equb.collection.outstanding"), value: formatAmount(row.outstandingAmount, currency) },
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
      <SettingsCard title={row.personName ?? "Member"} description={translateKey(en.equb.members.profileInThisOrganization)}>
        {profile.map((item) => (
          <SettingsRow key={item.label} label={item.label} value={item.value} muted={item.muted} />
        ))}
      </SettingsCard>
      <SettingsCard title={translateKey(en.equb.members.savingAndPositions)}>
        {saving.map((item) => (
          <SettingsRow key={item.label} label={item.label} value={item.value} muted={item.muted} />
        ))}
      </SettingsCard>
      <SettingsCard title={translateKey(en.edir.contributions.contributions)}>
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
