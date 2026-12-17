import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Index as Header } from "@/src/components/common/header";
import { Text } from "@/src/components/ui/text";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useTenantStore } from "@/src/store/tenant.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { CircleCheck } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, useTheme } from "react-native-paper";
import {
  closeMeeting,
  loadEdirData,
  loadMeetingData,
  recordMeetingAttendance,
} from "../data";
import { MeetingDetail } from "./meeting-detail";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

function errorText(error: unknown) {
  return getErrorMessage(error, translateKey(en.edir.governance.pleaseTryAgain, "edir.governance.pleaseTryAgain"));
}

export function MeetingDetailScreen() {
  const { colors } = useTheme();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const { meetingId } = useLocalSearchParams<{ meetingId: string }>();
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
        text1: translateKey(en.edir.meeting.youCannotRecordAttendanceForThisMeeting),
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
        text1: translateKey(en.edir.meeting.selectAttendanceForAtLeastOneMember),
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
      Toast.show({ type: "success", text1: translateKey(en.edir.meeting.meetingAttendanceSaved) });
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

  async function closeCurrentMeeting() {
    if (!tenantId || !workspaceId || !meetingId || !canManageMeetings) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.meeting.youCannotCloseThisMeeting),
      });
      return;
    }

    setClosing(true);
    try {
      await closeMeeting(tenantId, workspaceId, meetingId);
      await queryClient.invalidateQueries({
        queryKey: ["edir-meetings", tenantId, workspaceId],
      });
      Toast.show({ type: "success", text1: translateKey(en.edir.meeting.meetingClosed) });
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

  function confirmCloseMeeting() {
    if (closing || saving) return;
    openConfirmationModal({
      title: translateKey(en.edir.meeting.closeMeeting),
      content:
        translateKey(en.edir.meeting.closingThisMeetingWillFinalizeItAndPreventFurtherAttendanceChanges),
      okButtonText: translateKey(en.edir.meeting.closeMeeting2),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => void closeCurrentMeeting(),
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
      <View style={styles.center}>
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
      ? "Select an EDIR organization to view this meeting."
      : !workspaceId || workspaceQuery.data?.workspace?.status !== "ACTIVE"
        ? "The EDIR workspace is unavailable."
        : !canReadMeetings
          ? "You do not have permission to read meetings."
          : error
            ? errorText(error)
            : "This meeting could not be found.";

    return (
      <View style={styles.screen}>
        <Header title={translateKey(en.edir.meeting.meetingDetails)} />
        <View style={styles.center}>
          <Text disableTranslation>{message}</Text>
          <Button mode="outlined" onPress={() => router.back()}>
            {i18n.t(translateKey(en.edir.meeting.backToMeetings))}</Button>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Header
        title={translateKey(en.edir.meeting.meetingDetails)}
        actions={
          canManageMeetings && meeting.status !== "CLOSED"
            ? [
                {
                  icon: <CircleCheck size={22} color={colors.onPrimary} />,
                  onPress: confirmCloseMeeting,
                  animated: false,
                  disabled: closing || saving,
                  accessibilityLabel: translateKey(en.edir.meeting.closeMeeting2),
                },
              ]
            : []
        }
      />
      <MeetingDetail
        meeting={meeting}
        data={meetingData}
        tenantId={tenantId!}
        canManage={canManageMeetings}
        saving={saving}
        onSaveAttendance={(attendance) => void saveAttendance(attendance)}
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
