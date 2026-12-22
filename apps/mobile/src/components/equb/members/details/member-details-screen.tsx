import {
  SettingsCard,
  SettingsRow,
} from "@/src/components/edir/amount-settings/settings-card";
import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Select } from "@/src/components/ui/select";
import { Text } from "@/src/components/ui/text";
import { PasswordInput, textInputMode } from "@/src/components/ui/text-inputs";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useSignOut } from "@/src/hooks/use-sign-out";
import Toast from "@/src/utils/toast";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import {
  formatStatus,
  LoadingWorkspace,
  WorkspaceMessage,
} from "../../workspace-shared";
import {
  transferOwnership,
  useAllParticipants,
  useContributionHistory,
  useParticipant,
} from "../members-data";
import {
  formatAmount,
  formatShare,
  positionsLabel,
  savingLabel,
  type EqubCycle,
  type EqubParticipation,
  type MembersScope,
} from "../types";
import { ContributionHistory } from "./contribution-history";
import { MemberAvatar } from "@/src/components/common/member-avatar";
import { EvidencePreview } from "@/src/components/edir/contributions/evidence-preview";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

const formatDate = (value: string) => {
  const normalized = value
    .trim()
    .replace(
    /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/,
    "$1T$2",
    )
    .replace(/([+-]\d{2})$/, "$1:00");
  const date = new Date(normalized);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("en-ET", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
    : "Unavailable";
};

export function MemberDetailsScreen({
  scope,
  cycle,
  participationId,
  canReadPersons,
  canEditAvatar,
}: {
  scope: MembersScope;
  cycle: EqubCycle;
  participationId: string;
  canReadPersons: boolean;
  canEditAvatar: boolean;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const { handleSignOut } = useSignOut();
  const member = useParticipant(scope, participationId);
  const history = useContributionHistory(scope, participationId);
  const isCurrentChairperson =
    member.data?.isCurrentUserChairperson === true;
  const transferMembers = useAllParticipants(
    scope,
    isCurrentChairperson,
    "ACTIVE",
  );
  const candidates = useMemo(() => {
    const candidateMap = new Map<string, EqubParticipation>();
    for (const candidate of transferMembers.data ?? []) {
      if (
        candidate.role?.toUpperCase() !== "CHAIRPERSON" &&
        !candidateMap.has(candidate.userId)
      ) {
        candidateMap.set(candidate.userId, candidate);
      }
    }
    return [...candidateMap.values()];
  }, [transferMembers.data]);

  function openTransferSheet() {
    openBottomSheet({
      show: true,
      title: translateKey(en.equb.members.transferOwnership),
      showCloseIcon: true,
      snapPoints: "auto",
      keyboardBehavior: "interactive",
      fitToContents: true,
      containerStyle: {
        body: {
          paddingBottom: 16,
          paddingHorizontal: 16,
        },
        header: {
          paddingBottom: 8,
          paddingHorizontal: 5,
        },
      },
      children: (
        <TransferOwnershipContent
          scope={scope}
          candidates={candidates}
          onTransferred={async () => {
            closeBottomSheet();
            Toast.show({
              type: "success",
              text1: translateKey(
                en.equb.members.ownershipTransferredSmsNotice,
              ),
            });
            await handleSignOut();
          }}
        />
      ),
    });
  }

  function openTransferOwnership() {
    if (transferMembers.isLoading) {
      openBottomSheet({
        show: true,
        title: translateKey(en.equb.members.transferOwnership),
        showCloseIcon: true,
        children: <Text>{translateKey(en.equb.members.loadingMembers)}</Text>,
      });
      return;
    }
    if (transferMembers.error) {
      openBottomSheet({
        show: true,
        title: translateKey(en.equb.members.transferOwnership),
        showCloseIcon: true,
        children: (
          <View>
            <Text>
              {translateKey(en.equb.members.couldNotLoadActiveMembers)}
            </Text>
            <Button
              title={translateKey(en.common.tryAgain)}
              onPress={() => {
                closeBottomSheet();
                void transferMembers.refetch();
              }}
              mode={buttonMode.OUTLINE}
            />
          </View>
        ),
      });
      return;
    }
    openTransferSheet();
  }

  if (member.isLoading) return <LoadingWorkspace />;
  if (member.error || !member.data) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.members.memberUnavailable)}
        description={translateKey(
          en.equb.members
            .weCouldNotLoadThisMemberCheckYourConnectionAndTryAgain,
        )}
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
  const restricted = (missing: string) =>
    canReadPersons ? missing : "Restricted";
  const profile: { label: string; value: string; muted?: boolean }[] = [
    {
      label: translateKey(en.equb.members.fullName),
      value: row.personName ?? restricted("Name unavailable"),
      muted: !row.personName,
    },
    {
      label: translateKey(en.common.phone),
      value: row.phone ?? restricted("Not provided"),
      muted: !row.phone,
    },
    ...(row.alternatePhone
      ? [
          {
            label: translateKey(en.equb.members.additionalPhone),
            value: row.alternatePhone,
          },
        ]
      : []),
    ...(row.identityType
      ? [
          {
            label: translateKey(en.edir.identityType),
            value: row.identityType,
          },
        ]
      : []),
    { label: translateKey(en.common.role), value: row.role ?? "Member" },
    {
      label: translateKey(en.edir.member.status, "edir.member.status"),
      value: formatStatus(row.currentStatus),
    },
    {
      label: translateKey(en.equb.members.enrolled),
      value: row.joinedAt ? formatDate(row.joinedAt) : "Unavailable",
      muted: !row.joinedAt,
    },
  ];
  const saving: { label: string; value: string; muted?: boolean }[] = [
    {
      label: translateKey(en.equb.members.positions, "equb.members.positions"),
      value: positionsLabel(row),
    },
    {
      label: translateKey(en.equb.historyscreentsx.savingPerRound),
      value: savingLabel(row, cycle),
    },
    {
      label: translateKey(en.equb.members.shareOfPosition),
      value: formatShare(row.contributionFraction ?? 1),
    },
    ...(row.shareHolders ?? []).map((holder) => ({
      label: `Share holder · ${holder.personName ?? "Share holder"}`,
      value: formatShare(Number(holder.contributionFraction)),
    })),
    {
      label: translateKey(en.equb.members.winningRound),
      value: row.turnNo ? `Round ${row.turnNo}` : "Not assigned",
      muted: !row.turnNo,
    },
    {
      label: translateKey(en.equb.members.payoutStatus),
      value: formatStatus(row.payoutStatus ?? "NOT_SCHEDULED"),
    },
  ];
  const money = [
    {
      label: translateKey(en.equb.members.expectedContributions),
      value: formatAmount(row.expectedContributions, currency),
    },
    {
      label: translateKey(en.equb.members.recordedContributions),
      value: formatAmount(row.recordedContributions, currency),
    },
    {
      label: translateKey(
        en.equb.collection.outstanding,
        "equb.collection.outstanding",
      ),
      value: formatAmount(row.outstandingAmount, currency),
    },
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
      {isCurrentChairperson ? (
        <SettingsCard title={translateKey(en.equb.members.transferOwnership)}>
          <Button
            title={translateKey(en.equb.members.transferOwnership)}
            onPress={openTransferOwnership}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        </SettingsCard>
      ) : null}
      <SettingsCard
        title={row.personName ?? "Member"}
        description={translateKey(en.equb.members.profileInThisOrganization)}
      >
        <View style={styles.avatar}>
          <MemberAvatar
            name={row.personName ?? "Member"}
            tenantId={scope.tenantId}
            avatarUri={row.avatarUri}
            size={68}
            editable={canEditAvatar}
            uploadUrl={`/api/equb/tenants/${encodeURIComponent(scope.tenantId)}/workspaces/${encodeURIComponent(scope.workspaceId)}/cycles/${encodeURIComponent(scope.cycleId)}/participants/${encodeURIComponent(participationId)}/avatar`}
            onAvatarUpdated={async () => {
              await member.refetch();
              await Promise.all([
                queryClient.invalidateQueries({
                  queryKey: ["platform-profile", scope.tenantId],
                }),
                queryClient.invalidateQueries({
                  queryKey: ["equb-participants", scope.tenantId],
                }),
                queryClient.invalidateQueries({
                  queryKey: ["edir-members", scope.tenantId],
                }),
                queryClient.invalidateQueries({
                  queryKey: ["edir-meetings", scope.tenantId],
                }),
              ]);
            }}
          />
        </View>
        {profile.map((item) => (
          <SettingsRow
            key={item.label}
            label={item.label}
            value={item.value}
            muted={item.muted}
          />
        ))}
        {row.identityValue ? (
          <EvidencePreview
            tenantId={scope.tenantId}
            fileId={row.identityValue}
            label={
              row.identityType
                ? i18n.t(
                    translateKey(en.evidence.viewIdentityDocument),
                    { value0: row.identityType },
                  )
                : undefined
            }
          />
        ) : null}
      </SettingsCard>
      <SettingsCard title={translateKey(en.equb.members.savingAndPositions)}>
        {saving.map((item) => (
          <SettingsRow
            key={item.label}
            label={item.label}
            value={item.value}
            muted={item.muted}
          />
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

function TransferOwnershipContent({
  scope,
  candidates,
  onTransferred,
}: {
  scope: MembersScope;
  candidates: EqubParticipation[];
  onTransferred: () => Promise<void>;
}) {
  const [selectedParticipationId, setSelectedParticipationId] = useState("");
  const [password, setPassword] = useState("");
  const [transferring, setTransferring] = useState(false);
  const selectedMember = candidates.find(
    (member) => member.cycleParticipationId === selectedParticipationId,
  );

  async function submitTransfer() {
    if (!selectedParticipationId || !password || transferring) return;
    setTransferring(true);
    try {
      await transferOwnership(scope, selectedParticipationId, password);
      await onTransferred();
    } catch {
      // The API request interceptor presents the failure to the user.
    } finally {
      setTransferring(false);
    }
  }

  return (
    <View className="gap-0">
      <Text>{translateKey(en.equb.members.chooseNewChairperson)}</Text>
      {candidates.length ? (
        <Select
          label={translateKey(en.equb.members.newChairperson)}
          placeholder={translateKey(en.equb.members.searchAndSelectMember)}
          headerTitle={translateKey(en.equb.members.selectNewChairperson)}
          value={
            selectedMember
              ? `${selectedMember.personName ?? translateKey(en.equb.members.member)} · ${selectedMember.phone ?? ""}`
              : undefined
          }
          data={candidates.map((candidate) => ({
            title: `${candidate.personName ?? translateKey(en.equb.members.member)} · ${candidate.phone ?? ""}`,
            value: candidate.cycleParticipationId,
            onPress: () =>
              setSelectedParticipationId(candidate.cycleParticipationId),
          }))}
          menuSearch={{
            placeholder: translateKey(
              en.equb.members.searchMembersByNameOrPhone,
            ),
            filterKey: "title",
            emptyText: translateKey(en.equb.members.noMatchingMembers),
          }}
          containerStyle={{ marginTop: 0, marginBottom: 10 }}
        />
      ) : (
        <Text>
          {translateKey(en.equb.members.noOtherActiveMembersForChairperson)}
        </Text>
      )}
      <PasswordInput
        bottomSheetInput
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        style={{ marginTop: 0, marginBottom: 0 }}
        label={translateKey(en.equb.members.currentPassword)}
        mode={textInputMode.OUTLINE}
        outlineStyle={{
          borderRadius: 7,
        }}
        disabled={transferring}
      />
      <View>
        <Button
          title={translateKey(en.equb.members.transferOwnership)}
          onPress={() => void submitTransfer()}
          loading={transferring}
          disabled={!selectedParticipationId || !password || transferring}
          style={{ marginBottom: 0 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  avatar: { alignItems: "center", paddingVertical: 8 },
});
