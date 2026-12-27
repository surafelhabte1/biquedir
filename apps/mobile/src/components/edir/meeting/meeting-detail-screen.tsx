import { Index as Header } from "@/src/components/common/header";
import {
  CodeConfirmationModal,
  generateConfirmationCode,
} from "@/src/components/common/code-confirmation-modal";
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
  ClipboardCheck,
  Gavel,
  MoreHorizontal,
  UserPlus,
  XCircle,
  type LucideIcon,
} from "lucide-react-native";
import { use, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import {
  closeMeeting,
  updateMeetingMembers,
  cancelMeeting,
  loadEdirData,
  loadMeetingData,
  loadGovernanceData,
  recordMeetingAttendance,
} from "../data";
import type { GovernanceDecision, MeetingData } from "../data";
import { MeetingAttendanceView, MeetingDetailsView } from "./meeting-detail";
import { SegmentTabs } from "./meeting-ui";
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
  const [activeTab, setActiveTab] = useState<"details" | "attendance">(
    "details",
  );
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
    const phrase = generateConfirmationCode();
    openModal({
      content: (
        <CodeConfirmationModal
          phrase={phrase}
          title={en.edir.meeting.confirmClosingMeeting}
          instructions={en.edir.meeting.enterMeetingCloseCodeInstructions}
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
      header: { show: false, showCloseIcon: false },
    });
  }

  function recordDecision() {
    if (!tenantId || !workspaceId || !meetingId || meeting?.status === "CLOSED")
      return;
    router.push({
      pathname: "/edir/governance-form",
      params: { form: "decision", meetingId },
    });
  }

  function viewDecision(decision: GovernanceDecision) {
    router.push({
      pathname: "/edir/decision/[decisionId]",
      params: { decisionId: decision.decisionId },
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
  const meetingDecisions = (governanceQuery.data?.decisions ?? []).filter(
    (decision) => decision.meetingId === meeting.meetingId,
  );

  // A meeting records one decision: once it exists, it can only be viewed.
  const decisionsLocked =
    meeting.status === "CLOSED" ||
    meeting.status === "CANCELLED" ||
    meetingDecisions.length > 0;
  const busy = closing || saving;
  const meetingActions: MeetingAction[] = [
    ...(canManageMeetings && meeting.status === "SCHEDULED"
      ? [
          {
            label: en.edir.meeting.recordAttendance,
            icon: ClipboardCheck,
            onPress: () => setActiveTab("attendance"),
          },
        ]
      : []),
    ...(canManageMeetings && !decisionsLocked
      ? [
          {
            label: en.edir.meeting.recordDecision,
            icon: Gavel,
            onPress: recordDecision,
          },
        ]
      : []),
    ...(canAddMembersToMeeting
      ? [
          {
            label: en.edir.meeting.addMembersAccessibilityLabel,
            icon: UserPlus,
            onPress: addMembersToMeeting,
          },
        ]
      : []),
    ...(canCloseMeeting
      ? [
          {
            label: en.edir.meeting.closeMeeting2,
            icon: CircleCheck,
            onPress: confirmCloseMeeting,
          },
        ]
      : []),
    ...(canCancelMeeting
      ? [
          {
            label: en.edir.meeting.cancelMeeting,
            icon: XCircle,
            danger: true,
            onPress: confirmCancelMeeting,
          },
        ]
      : []),
  ];
  const openMeetingActions = () =>
    openBottomSheet({
      title: i18n.t(translateKey(en.edir.meeting.meetingActions)),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: false,
      children: (
        <View style={{ paddingBottom: 16 }}>
          {meetingActions.map(({ label, icon: Icon, danger, onPress }) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              android_ripple={{ color: colors.outlineVariant }}
              onPress={() => {
                closeBottomSheet();
                onPress();
              }}
              style={styles.sheetRow}
            >
              <Icon size={19} color={danger ? colors.error : colors.primary} />
              <Text
                disableTranslation
                style={[
                  styles.sheetLabel,
                  { color: danger ? colors.error : colors.onSurface },
                ]}
              >
                {i18n.t(translateKey(label))}
              </Text>
            </Pressable>
          ))}
        </View>
      ),
      containerStyle: {
        header: { paddingHorizontal: 0 },
        body: { paddingHorizontal: 20 },
      },
    });
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header title={meeting.title} />
      {canManageMeetings ? (
        <SegmentTabs
          value={activeTab}
          onChange={setActiveTab}
          style={{ marginHorizontal: 12, marginTop: 10 }}
          options={[
            {
              value: "details",
              label: i18n.t(translateKey(en.common.details)),
            },
            {
              value: "attendance",
              label: i18n.t(translateKey(en.edir.meeting.attendance)),
            },
          ]}
        />
      ) : null}
      {canManageMeetings && activeTab === "attendance" ? (
        <MeetingAttendanceView
          meeting={meeting}
          data={meetingData}
          tenantId={tenantId}
          canManage={canManageMeetings}
          saving={saving}
          onSaveAttendance={confirmSaveAttendance}
        />
      ) : (
        <MeetingDetailsView
          meeting={meeting}
          decisions={meetingDecisions}
          onRecordDecision={
            canManageMeetings && !decisionsLocked ? recordDecision : undefined
          }
          onOpenDecision={viewDecision}
        />
      )}
      {activeTab === "details" && meetingActions.length ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={i18n.t(
              translateKey(en.edir.member.moreActions),
            )}
            onPress={openMeetingActions}
            disabled={busy}
            style={[
              styles.moreButton,
              { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 },
            ]}
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <MoreHorizontal size={18} color={colors.onPrimary} />
            )}
            <Text
              disableTranslation
              style={[styles.moreText, { color: colors.onPrimary }]}
            >
              {i18n.t(translateKey(en.edir.member.moreActions))}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

type MeetingAction = {
  label: string;
  icon: LucideIcon;
  danger?: boolean;
  onPress: () => void;
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
  },
  moreButton: {
    minHeight: 46,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  moreText: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 13,
  },
  sheetLabel: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    padding: 24,
  },
});
