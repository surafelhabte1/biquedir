import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Select } from "@/src/components/ui/select";
import { Text } from "@/src/components/ui/text";
import { PasswordInput, textInputMode } from "@/src/components/ui/text-inputs";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useSignOut } from "@/src/hooks/use-sign-out";
import Toast from "@/src/utils/toast";
import { useMemo, useState, type ReactNode } from "react";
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
import {
  Pill,
  statusTone,
  toneColors,
  type Tone,
} from "@/src/components/ui/design-kit";
import { memberStatus } from "../member-status";
import { scale } from "react-native-size-matters";

const formatDate = (value: string) => {
  const normalized = value
    .trim()
    .replace(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/, "$1T$2")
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
  isMemberView = false,
}: {
  scope: MembersScope;
  cycle: EqubCycle;
  participationId: string;
  canReadPersons: boolean;
  canEditAvatar: boolean;
  /** Members see names and photos only, not contact or ID details. */
  isMemberView?: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const queryClient = useQueryClient();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const { handleSignOut } = useSignOut();
  const member = useParticipant(scope, participationId);
  const history = useContributionHistory(scope, participationId);
  const isCurrentChairperson = member.data?.isCurrentUserChairperson === true;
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
  const t = (key: string) => i18n.t(translateKey(key));
  const restricted = (missing: string) =>
    canReadPersons ? missing : "Restricted";
  const name = row.personName ?? restricted("Name unavailable");
  const payout = memberStatus(row);
  const positions = positionsLabel(row);

  const contact: DetailItem[] = isMemberView
    ? []
    : [
        {
          label: t(en.common.phone),
          value: row.phone ?? restricted("Not provided"),
          muted: !row.phone,
        },
        {
          label: t(en.equb.members.additionalPhone),
          value: row.alternatePhone || "—",
          muted: !row.alternatePhone,
        },
        ...(row.identityType
          ? [{ label: t(en.edir.identityType), value: row.identityType }]
          : []),
      ];
  const profile: DetailItem[] = [
    ...contact,
    { label: t(en.common.role), value: row.role ?? "Member" },
    {
      label: t(en.equb.members.enrolled),
      value: row.joinedAt ? formatDate(row.joinedAt) : "Unavailable",
      muted: !row.joinedAt,
    },
  ];
  const saving: DetailItem[] = [
    {
      label: t(en.equb.members.positions),
      value: `#${positions}`,
    },
    {
      label: t(en.equb.historyscreentsx.savingPerRound),
      value: savingLabel(row, cycle),
    },
    {
      label: t(en.equb.members.shareOfPosition),
      value: formatShare(row.contributionFraction ?? 1),
    },
    ...(row.shareHolders ?? []).map((holder) => ({
      label: `Share holder · ${holder.personName ?? "Share holder"}`,
      value: formatShare(Number(holder.contributionFraction)),
    })),
    {
      label: t(en.equb.members.winningRound),
      value: row.turnNo ? `Round ${row.turnNo}` : "Not assigned",
      muted: !row.turnNo,
    },
    {
      label: t(en.equb.members.payoutStatus),
      value: "",
      pill: payout,
    },
  ];
  const outstanding = Number(row.outstandingAmount ?? 0);
  const money = [
    {
      label: t(en.equb.members.statExpected),
      value: formatAmount(row.expectedContributions, currency),
      color: colors.onSurface,
    },
    {
      label: t(en.equb.members.statRecorded),
      value: formatAmount(row.recordedContributions, currency),
      color: toneColors(theme, "success").fg,
    },
    {
      label: t(en.equb.collection.outstanding),
      value: formatAmount(row.outstandingAmount, currency),
      color: outstanding > 0 ? colors.error : colors.onSurface,
    },
  ];

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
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
      <View style={[styles.hero, { backgroundColor: colors.primary }]}>
        <View style={[styles.avatarRing, { backgroundColor: colors.surface }]}>
          <MemberAvatar
            name={row.personName ?? "Member"}
            tenantId={scope.tenantId}
            avatarUri={row.avatarUri}
            size={72}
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
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.heroName, { color: colors.onPrimary }]}
        >
          {name}
        </Text>
        <View style={styles.heroPills}>
          <View style={[styles.heroPill, { backgroundColor: colors.surface }]}>
            <Text
              disableTranslation
              style={[styles.heroPillText, { color: colors.primary }]}
            >
              {`${t(en.common.position)} #${positions}`}
            </Text>
          </View>
          <Pill
            label={formatStatus(row.currentStatus)}
            tone={statusTone(row.currentStatus)}
          />
        </View>
      </View>

      <View style={styles.stats}>
        {money.map((item) => (
          <View
            key={item.label}
            style={[
              styles.stat,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.statLabel, { color: colors.onSurfaceVariant }]}
            >
              {item.label}
            </Text>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.statValue, { color: item.color }]}
            >
              {item.value}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.cards}>
        <DetailCard
          title={t(en.equb.members.profile)}
          description={t(en.equb.members.profileInThisOrganization)}
          items={profile}
        >
          {row.identityValue ? (
            <EvidencePreview
              tenantId={scope.tenantId}
              fileId={row.identityValue}
              label={
                row.identityType
                  ? i18n.t(translateKey(en.evidence.viewIdentityDocument), {
                      value0: row.identityType,
                    })
                  : undefined
              }
            />
          ) : null}
        </DetailCard>
        <DetailCard
          title={t(en.equb.members.savingAndPositions)}
          items={saving}
        />
        <ContributionHistory items={history.data} loading={history.isLoading} />
        {isCurrentChairperson ? (
          <DetailCard title={t(en.equb.members.transferOwnership)} items={[]}>
            <Button
              title={translateKey(en.equb.members.transferOwnership)}
              onPress={openTransferOwnership}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
              style={{ marginBottom: 0 }}
            />
          </DetailCard>
        ) : null}
      </View>
    </ScrollView>
  );
}

type DetailItem = {
  label: string;
  value: string;
  muted?: boolean;
  pill?: { label: string; tone: Tone };
};

// White card with a title and label / value rows split by dashed lines.
export function DetailCard({
  title,
  description,
  items,
  children,
}: {
  title: string;
  description?: string;
  items: DetailItem[];
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.cardHead}>
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        {description ? (
          <Text
            disableTranslation
            style={[styles.cardDescription, { color: colors.onSurfaceVariant }]}
          >
            {description}
          </Text>
        ) : null}
      </View>
      {items.map((item, index) => (
        <View
          key={`${item.label}-${index}`}
          style={[
            styles.detailRow,
            index < items.length - 1 && {
              borderBottomWidth: 1,
              borderStyle: "dashed",
              borderBottomColor: colors.outlineVariant,
            },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.detailLabel, { color: colors.onSurfaceVariant }]}
          >
            {item.label}
          </Text>
          {item.pill ? (
            <Pill label={item.pill.label} tone={item.pill.tone} />
          ) : (
            <Text
              disableTranslation
              numberOfLines={2}
              style={[
                styles.detailValue,
                {
                  color: item.muted
                    ? colors.onSurfaceVariant
                    : colors.onSurface,
                },
              ]}
            >
              {item.value}
            </Text>
          )}
        </View>
      ))}
      {children}
    </View>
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
  content: { paddingBottom: 32 },
  hero: {
    alignItems: "center",
    paddingTop: 8,
    paddingBottom: 52,
    paddingHorizontal: 16,
    gap: 8,
  },
  avatarRing: {
    padding: 3,
    borderRadius: 999,
  },
  heroName: {
    fontSize: scale(17),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  heroPills: { flexDirection: "row", gap: 6 },
  heroPill: {
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroPillText: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansBold",
  },
  stats: {
    flexDirection: "row",
    gap: 8,
    marginTop: -36,
    paddingHorizontal: 16,
  },
  stat: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  statLabel: { fontSize: scale(10.5) },
  statValue: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  cards: { padding: 16, paddingTop: 12, gap: 12 },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 4,
  },
  cardHead: { gap: 2, marginBottom: 4 },
  cardTitle: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  cardDescription: { fontSize: scale(11) },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 10,
  },
  detailLabel: { fontSize: scale(11.5) },
  detailValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
});
