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

function errorText(error: unknown) {
  return getErrorMessage(error, "Please try again.");
}

export function MeetingDetailScreen() {
  const { colors } = useTheme();
  const tenantId = useTenantStore((state) => state.tenant?.id);
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const { meetingId } = useLocalSearchParams<{ meetingId: string }>();
  const workspaceQuery = useQuery({
    queryKey: ["edir-workspace", tenantId],
    queryFn: () => loadEdirData(tenantId!),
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
        text1: "You cannot record attendance for this meeting.",
      });
      return;
    }
    if (!meeting?.scheduledAt) {
      Toast.show({
        type: "error",
        text1: "This meeting has no scheduled date.",
      });
      return;
    }
    if (!attendance.length) {
      Toast.show({
        type: "error",
        text1: "Select attendance for at least one member.",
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
      Toast.show({ type: "success", text1: "Meeting attendance saved." });
    } catch (saveError) {
      Toast.show({
        type: "error",
        text1: "Could not save attendance",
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
        text1: "You cannot close this meeting.",
      });
      return;
    }

    setClosing(true);
    try {
      await closeMeeting(tenantId, workspaceId, meetingId);
      await queryClient.invalidateQueries({
        queryKey: ["edir-meetings", tenantId, workspaceId],
      });
      Toast.show({ type: "success", text1: "Meeting closed." });
    } catch (closeError) {
      Toast.show({
        type: "error",
        text1: "Could not close meeting",
        text2: errorText(closeError),
      });
    } finally {
      setClosing(false);
    }
  }

  function confirmCloseMeeting() {
    if (closing || saving) return;
    openConfirmationModal({
      title: "Close meeting?",
      content:
        "Closing this meeting will finalize it and prevent further attendance changes.",
      okButtonText: "Close meeting",
      cancelButtonText: "Cancel",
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
        <Header title="Meeting details" />
        <View style={styles.center}>
          <Text disableTranslation>{message}</Text>
          <Button mode="outlined" onPress={() => router.back()}>
            Back to meetings
          </Button>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Header
        title="Meeting details"
        actions={
          canManageMeetings && meeting.status !== "CLOSED"
            ? [
                {
                  icon: <CircleCheck size={22} color={colors.onPrimary} />,
                  onPress: confirmCloseMeeting,
                  animated: false,
                  disabled: closing || saving,
                  accessibilityLabel: "Close meeting",
                },
              ]
            : []
        }
      />
      <MeetingDetail
        meeting={meeting}
        data={meetingData}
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
