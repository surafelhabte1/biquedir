import { Index as Header } from "@/src/components/common/header";
import {
  Index as ContextMenu,
  type MenuItemtype,
} from "@/src/components/common/menu";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useTenantStore } from "@/src/store/tenant.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import {
  CircleCheck,
  MoreVertical,
  UserPlus,
  XCircle,
} from "lucide-react-native";
import { use, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import {
  closeMeeting,
  updateMeetingMembers,
  cancelMeeting,
  deleteGovernanceDecision,
  loadEdirData,
  loadMeetingData,
  loadGovernanceData,
  recordMeetingAttendance,
} from "../data";
import type { MeetingData } from "../data";
import { MeetingDetail } from "./meeting-detail";
import { MeetingTabs, type MeetingTab } from "./meeting-tabs";
import { GovernanceDecisionForm } from "../governance/governance-decision-form";
import { DecisionDetails } from "../governance/decision-details";
import { openMemberSelectionSheet } from "../contributions/penalty-member-selection-screen";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import Button, { buttonMode } from "../../ui/button";
import { scale } from "react-native-size-matters";

function errorText(error: unknown) {
  return getErrorMessage(
    error,
    translateKey(
      en.edir.governance.pleaseTryAgain,
      "edir.governance.pleaseTryAgain",
    ),
  );
}

function MeetingCloseCodeModal({
  phrase,
  onConfirm,
  onCancel,
}: {
  phrase: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState("");
  const { colors } = useTheme();
  return (
    <View style={{ gap: 12 }}>
      <Text disableTranslation variant="titleMedium">
        {i18n.t(translateKey(en.edir.meeting.confirmClosingMeeting))}
      </Text>
      <Text disableTranslation>
        {i18n.t(
          translateKey(en.edir.meeting.enterMeetingCloseCodeInstructions),
        )}
      </Text>
      <Text
        disableTranslation
        style={{ fontSize: scale(24), letterSpacing: 4, textAlign: "center" }}
      >
        {phrase}
      </Text>
      <TextInput
        label={i18n.t(translateKey(en.edir.meeting.confirmationCodeLabel))}
        mode={textInputMode.OUTLINE}
        keyboardType="number-pad"
        maxLength={6}
        value={value}
        onChangeText={(next) => setValue(next.replace(/\D/g, ""))}
      />
      <View style={{ gap: 8 }}>
        <Button
          mode={buttonMode.OUTLINE}
          onPress={onCancel}
          title={translateKey(en.common.cancel)}
          textColor={colors.primary}
        />
        <Button
          mode={buttonMode.CONTAINED}
          disabled={value !== phrase}
          onPress={onConfirm}
          title={translateKey(en.common.confirm)}
        />
      </View>
    </View>
  );
}

export function MeetingDetailScreen() {
  const { colors } = useTheme();
  const { meetingId, workspaceId: routeWorkspaceId } = useLocalSearchParams<{
    meetingId: string;
    workspaceId?: string;
  }>();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = routeWorkspaceId ?? tenant?.workspaceId;
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [activeTab, setActiveTab] = useState<MeetingTab>("details");
  const openModal = useModalStore((state) => state.openModal);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const workspaceQuery = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspace = workspaceQuery.data?.workspace;
  const workspaceId = workspace?.workspaceId;
  const canReadMeetings =
    workspace?.status === "ACTIVE" &&
    workspaceQuery.data?.actions?.readMeetings === true;
  const canManageMeetings =
    workspace?.status === "ACTIVE" &&
    workspaceQuery.data?.actions?.manageMeetings === true;
  const meetingsQuery = useQuery({
    queryKey: ["edir-meetings", tenantId, workspaceId],
    queryFn: () => loadMeetingData(tenantId!, workspaceId!),
    enabled: Boolean(tenantId && workspaceId && canReadMeetings),
    retry: false,
  });
  const governanceQuery = useQuery({
    queryKey: ["edir-governance", tenantId, workspaceId],
    queryFn: () => loadGovernanceData(tenantId!, workspaceId!),
    enabled: Boolean(tenantId && workspaceId && canReadMeetings),
    retry: false,
  });
  const meetingData = meetingsQuery.data;
  const meeting = meetingData?.meetings.find(
    (item) => item.meetingId === meetingId,
  );
  const isLoading =
    workspaceQuery.isLoading ||
    (Boolean(workspaceId && canReadMeetings) && meetingsQuery.isLoading);
  const error = workspaceQuery.error ?? meetingsQuery.error;

  async function saveAttendance(
    attendance: { membershipId: string; status: string }[],
  ) {
    if (!tenantId || !workspaceId || !meetingId || !canManageMeetings) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.edir.meeting.youCannotRecordAttendanceForThisMeeting,
        ),
      });
      return;
    }
    if (!meeting?.scheduledAt) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.meeting.thisMeetingHasNoScheduledDate),
      });
      return;
    }
    if (!attendance.length) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.edir.meeting.selectAttendanceForAtLeastOneMember,
        ),
      });
      return;
    }

    setSaving(true);
    try {
      await recordMeetingAttendance(tenantId, workspaceId, meetingId, {
        heldAt: meeting.scheduledAt,
        attendance,
      });
      await queryClient.invalidateQueries({
        queryKey: ["edir-meetings", tenantId, workspaceId],
      });
      Toast.show({
        type: "success",
        text1: translateKey(en.edir.meeting.meetingAttendanceSaved),
      });
    } catch (saveError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.meeting.couldNotSaveAttendance),
        text2: errorText(saveError),
      });
    } finally {
      setSaving(false);
    }
  }

  function confirmSaveAttendance(
    attendance: { membershipId: string; status: string }[],
  ) {
    const confirmationMessage =
      meeting?.status === "HELD"
        ? en.edir.meeting.saveAttendanceRegularConfirmationMessage
        : en.edir.meeting.saveAttendanceConfirmationMessage;
    openConfirmationModal({
      title: i18n.t(translateKey(en.edir.meeting.confirmSaveAttendance)),
      content: i18n.t(translateKey(confirmationMessage)),
      okButtonText: i18n.t(translateKey(en.edir.meeting.saveAttendance)),
      cancelButtonText: i18n.t(translateKey(en.common.cancel)),
      onOk: () => void saveAttendance(attendance),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  async function closeCurrentMeeting() {
    if (!tenantId || !workspaceId || !meetingId || !canManageMeetings) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.meeting.youCannotCloseThisMeeting),
      });
      return;
    }
    if (meeting?.attendance.some((row) => row.status === "INVITED")) {
      Toast.show({
        type: "error",
        text1: i18n.t(
          translateKey(en.edir.meeting.recordAttendanceForInvitedMembers),
        ),
      });
      return;
    }

    setClosing(true);
    try {
      const closedMeeting = await closeMeeting(
        tenantId,
        workspaceId,
        meetingId,
      );
      queryClient.setQueryData<MeetingData>(
        ["edir-meetings", tenantId, workspaceId],
        (current) =>
          current
            ? {
                ...current,
                meetings: current.meetings.map((item) =>
                  item.meetingId === meetingId
                    ? { ...item, status: closedMeeting.status }
                    : item,
                ),
              }
            : current,
      );
      await queryClient.invalidateQueries({
        queryKey: ["edir-meetings", tenantId, workspaceId],
      });
      Toast.show({
        type: "success",
        text1: translateKey(en.edir.meeting.meetingClosed),
      });
    } catch (closeError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.meeting.couldNotCloseMeeting),
        text2: errorText(closeError),
      });
    } finally {
      setClosing(false);
    }
  }

  function addMembersToMeeting() {
    if (!tenantId || !workspaceId || !meeting || meeting.status !== "SCHEDULED")
      return;
    const selectableMembers = new Map<
      string,
      { membershipId: string; memberNumber: string; memberName: string }
    >();
    for (const member of meetingData?.members ?? []) {
      selectableMembers.set(member.membershipId, {
        membershipId: member.membershipId,
        memberNumber: member.memberNumber,
        memberName: member.name,
      });
    }
    for (const member of meeting.attendance) {
      if (!selectableMembers.has(member.membershipId)) {
        selectableMembers.set(member.membershipId, {
          membershipId: member.membershipId,
          memberNumber: member.memberNumber,
          memberName: member.memberName,
        });
      }
    }
    const members = [...selectableMembers.values()];
    if (!members.length) return;
    const currentIds = new Set(
      meeting.attendance.map((row) => row.membershipId),
    );
    openMemberSelectionSheet({
      members,
      selectedMembershipIds: [...currentIds],
      confirmButtonLabel: translateKey(en.common.save, "common.save"),
      onCancel: closeBottomSheet,
      onConfirm: async (membershipIds) => {
        const selectedIds = new Set(membershipIds);
        const unchanged =
          selectedIds.size === currentIds.size &&
          [...selectedIds].every((membershipId) =>
            currentIds.has(membershipId),
          );
        if (unchanged) {
          closeBottomSheet();
          return;
        }
        try {
          const result = await updateMeetingMembers(
            tenantId,
            workspaceId,
            meeting.meetingId,
            { membershipIds },
          );
          closeBottomSheet();
          await queryClient.invalidateQueries({
            queryKey: ["edir-meetings", tenantId, workspaceId],
          });
          Toast.show({
            type: "success",
            text1: result.removedCount
              ? translateKey(en.edir.meeting.meetingMembersUpdated)
              : i18n.t(translateKey(en.edir.meeting.membersAdded), {
                  count: result.addedCount,
                }),
          });
        } catch (error) {
          Toast.show({
            type: "error",
            text1: i18n.t(
              translateKey(en.edir.meeting.couldNotUpdateMeetingMembers),
            ),
            text2: errorText(error),
          });
        }
      },
    });
  }

  function confirmCloseMeeting() {
    if (closing || saving) return;
    const phrase = String(100000 + Math.floor(Math.random() * 900000));
    openModal({
      content: (
        <MeetingCloseCodeModal
          phrase={phrase}
          onCancel={() => useModalStore.getState().closeModal()}
          onConfirm={() => {
            useModalStore.getState().closeModal();
            void closeCurrentMeeting();
          }}
        />
      ),
      showLoadingSpin: false,
      widthPercent: 90,
      dismissable: false,
    });
  }

  function recordDecision() {
    if (!tenantId || !workspaceId || !meetingId || meeting?.status === "CLOSED")
      return;
    openBottomSheet({
      title: i18n.t(translateKey(en.edir.governance.recordMeetingDecision)),
      snapPoints: "auto",
      fitToContents: true,
      children: (
        <GovernanceDecisionForm
          tenantId={tenantId}
          workspaceId={workspaceId}
          canReadMeetings
          initialMeetingId={meetingId}
          onSaved={closeBottomSheet}
          onCancel={closeBottomSheet}
        />
      ),
      scrollableContent: false,
      containerStyle: {
        header: { paddingHorizontal: 5 },
        body: { paddingHorizontal: 15 },
      },
    });
  }

  function viewDecision() {
    const decision = (governanceQuery.data?.decisions ?? []).find(
      (item) => item.meetingId === meetingId,
    );
    if (!decision) return recordDecision();
    openBottomSheet({
      title: i18n.t(translateKey(en.edir.meeting.meetingDecision)),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: false,
      children: (
        <View style={{ gap: 12 }}>
          <Text disableTranslation variant="titleMedium">
            {decision.decisionType}
          </Text>
          <DecisionDetails text={decision.decisionText} />
          <Text disableTranslation>
            {decision.effectiveDate ??
              i18n.t(translateKey(en.edir.meeting.noEffectiveDate))}
          </Text>
          {canManageMeetings && meeting?.status !== "CLOSED" ? (
            <Button
              mode={buttonMode.OUTLINE}
              textColor={colors.error}
              onPress={() => confirmDeleteDecision(decision.decisionId)}
              title={translateKey(en.edir.governance.removeDecision)}
              style={{
                borderColor: colors.error,
              }}
            />
          ) : null}
        </View>
      ),
      containerStyle: {
        header: { paddingHorizontal: 5 },
        body: { paddingHorizontal: 20 },
      },
    });
  }

  function confirmDeleteDecision(decisionId: string) {
    if (meeting?.status === "CLOSED") return;
    const confirm = async () => {
      if (!tenantId || !workspaceId || meeting?.status === "CLOSED") return;
      try {
        await deleteGovernanceDecision(tenantId, workspaceId, decisionId);
        closeBottomSheet();
        useModalStore.getState().closeModal();
        await queryClient.invalidateQueries({
          queryKey: ["edir-governance", tenantId, workspaceId],
        });
        Toast.show({
          type: "success",
          text1: i18n.t(translateKey(en.edir.governance.decisionRemoved)),
        });
      } catch (error) {
        Toast.show({
          type: "error",
          text1: i18n.t(
            translateKey(en.edir.governance.couldNotRemoveDecision),
          ),
          text2: errorText(error),
        });
      }
    };
    openConfirmationModal({
      title: i18n.t(translateKey(en.edir.governance.removeDecision)),
      content: i18n.t(
        translateKey(en.edir.governance.removeDecisionConfirmation),
      ),
      okButtonText: i18n.t(translateKey(en.common.remove)),
      cancelButtonText: i18n.t(translateKey(en.common.cancel)),
      onOk: () => void confirm(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  function confirmCancelMeeting() {
    if (
      !tenantId ||
      !workspaceId ||
      !meetingId ||
      meeting?.status !== "SCHEDULED"
    )
      return;
    openConfirmationModal({
      title: i18n.t(
        translateKey(en.edir.meeting.cancelMeetingConfirmationTitle),
      ),
      content: i18n.t(
        translateKey(en.edir.meeting.cancelScheduledMeetingConfirmation),
      ),
      okButtonText: i18n.t(translateKey(en.edir.meeting.cancelMeeting)),
      cancelButtonText: i18n.t(translateKey(en.edir.meeting.keepMeeting)),
      onOk: () => {
        void cancelMeeting(tenantId, workspaceId, meetingId)
          .then(async () => {
            await queryClient.invalidateQueries({
              queryKey: ["edir-meetings", tenantId, workspaceId],
            });
            Toast.show({
              type: "success",
              text1: i18n.t(translateKey(en.edir.meeting.meetingCancelled)),
            });
          })
          .catch((error) =>
            Toast.show({
              type: "error",
              text1: i18n.t(
                translateKey(en.edir.meeting.couldNotCancelMeeting),
              ),
              text2: errorText(error),
            }),
          );
      },
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator />
      </View>
    );
  }

  if (
    !tenantId ||
    !workspaceId ||
    !canReadMeetings ||
    !meetingData ||
    !meeting ||
    error
  ) {
    const message = !tenantId
      ? i18n.t(
          translateKey(
            en.edir.meeting.selectAnEdirOrganizationToViewThisMeeting,
          ),
        )
      : !workspaceId || workspaceQuery.data?.workspace?.status !== "ACTIVE"
        ? i18n.t(translateKey(en.edir.meeting.theEdirWorkspaceIsUnavailable))
        : !canReadMeetings
          ? i18n.t(
              translateKey(
                en.edir.meeting.youDoNotHavePermissionToReadMeetings,
              ),
            )
          : error
            ? errorText(error)
            : i18n.t(translateKey(en.edir.meeting.thisMeetingCouldNotBeFound));

    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.edir.meeting.meetingDetails)} />
        <View style={styles.center}>
          <Text disableTranslation>{message}</Text>
          <Button
            mode={buttonMode.OUTLINE}
            onPress={() => router.back()}
            title={translateKey(en.edir.meeting.backToMeetings)}
          />
        </View>
      </View>
    );
  }

  const isMeetingClosed = meeting.status === "CLOSED";
  const canCloseMeeting =
    canManageMeetings && !isMeetingClosed && meeting.status !== "CANCELLED";
  const canAddMembersToMeeting =
    canManageMeetings &&
    meeting.status === "SCHEDULED" &&
    !!meeting.scheduledAt &&
    new Date(meeting.scheduledAt).getTime() > Date.now();
  const canCancelMeeting = canManageMeetings && meeting.status === "SCHEDULED";
  const headerActionItems: MenuItemtype[] = [
    ...(canCloseMeeting
      ? [
          {
            title: translateKey(en.edir.meeting.closeMeeting2),
            value: "close",
            leadingIcon: <CircleCheck size={20} color={colors.primary} />,
            onPress: confirmCloseMeeting,
            disabled: closing || saving,
          },
        ]
      : []),
    ...(canManageMeetings
      ? [
          {
            title: translateKey(en.edir.meeting.addMembersAccessibilityLabel),
            value: "add-members",
            leadingIcon: <UserPlus size={20} color={colors.primary} />,
            onPress: addMembersToMeeting,
            disabled: !canAddMembersToMeeting,
          },
          {
            title: translateKey(en.edir.meeting.cancelMeeting),
            value: "cancel",
            leadingIcon: <XCircle size={20} color={colors.error} />,
            onPress: confirmCancelMeeting,
            disabled: !canCancelMeeting,
          },
        ]
      : []),
  ];
  const headerActionsMenu = headerActionItems.length ? (
    <ContextMenu
      items={headerActionItems}
      headerTitle={translateKey(en.edir.meeting.meetingActions)}
      icon={<MoreVertical size={22} color={colors.onPrimary} />}
      accessibilityLabel={translateKey(en.edir.meeting.meetingActions)}
      showCloseIcon
      closeBeforePress
      style={{ paddingHorizontal: 12 }}
    />
  ) : null;
  const meetingDecisions = (governanceQuery.data?.decisions ?? []).filter(
    (decision) => decision.meetingId === meeting.meetingId,
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={translateKey(en.edir.meeting.meetingDetails)}
        headerRight={headerActionsMenu}
      />
      <MeetingTabs
        value={activeTab}
        onChange={setActiveTab}
        details={
          <MeetingDetail
            meeting={meeting}
            data={meetingData}
            tenantId={tenantId!}
            canManage={canManageMeetings}
            saving={saving}
            activeTab="details"
            onSaveAttendance={confirmSaveAttendance}
            decisions={meetingDecisions}
            onDecisionAction={
              meeting.status === "CLOSED" && !meetingDecisions.length
                ? undefined
                : viewDecision
            }
          />
        }
        attendance={
          <MeetingDetail
            meeting={meeting}
            data={meetingData}
            tenantId={tenantId!}
            canManage={canManageMeetings}
            saving={saving}
            activeTab="attendance"
            onSaveAttendance={confirmSaveAttendance}
            decisions={[]}
          />
        }
      />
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
