import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import {
  textInputMode,
  TextArea,
  TextInput,
} from "@/src/components/ui/text-inputs";
import { useTenantStore } from "@/src/store/tenant.store";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Index as Header } from "@/src/components/common/header";
import { ActivityIndicator } from "react-native-paper";
import { View } from "react-native";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { loadEdirData, scheduleMeeting } from "../data";
import { DateTimeField } from "../date-time-field";
import { CheckboxField } from "../checkbox-field";
import { Text } from "@/src/components/ui/text";
import { useState } from "react";
import { MeetingSchedule } from "../../../../../../packages/validation/src/edir";

type MeetingFormValues = {
  title: string;
  meetingType: "GENERAL_ASSEMBLY" | "COMMITTEE" | "SPECIAL" | "OTHER";
  scheduledAt: string;
  location: string;
  agenda: string;
  notifyMembers: boolean;
};

const meetingFields: FieldConfig<MeetingFormValues>[] = [
  {
    name: "title",
    element: TextInput,
    props: {
      label: "Meeting title",
      mode: textInputMode.OUTLINE,
      maxLength: 200,
    },
  },
  {
    name: "meetingType",
    element: StaticSelect,
    props: {
      label: "Meeting type",
      placeholder: "Choose meeting type",
      options: [
        { value: "GENERAL_ASSEMBLY", label: "General assembly" },
        { value: "COMMITTEE", label: "Committee" },
        { value: "SPECIAL", label: "Special meeting" },
        { value: "OTHER", label: "Other" },
      ],
    },
  },
  {
    name: "scheduledAt",
    element: DateTimeField,
    props: { label: "Date and time" },
  },
  {
    name: "location",
    element: TextInput,
    props: {
      label: "Location (optional)",
      mode: textInputMode.OUTLINE,
      maxLength: 300,
    },
  },
  {
    name: "agenda",
    element: TextArea,
    props: {
      label: "Agenda (optional)",
      mode: textInputMode.OUTLINE,
      maxLength: 5000,
      numberOfLines: 3,
      style: { minHeight: 80, textAlignVertical: "top" },
    },
  },
  {
    name: "notifyMembers",
    element: CheckboxField,
    props: {
      label: "Queue SMS notifications for members with a phone number",
    },
  },
];

const defaultValues: MeetingFormValues = {
  title: "",
  meetingType: "GENERAL_ASSEMBLY",
  scheduledAt: "",
  location: "",
  agenda: "",
  notifyMembers: true,
};

function meetingScheduleSchema(serverNow: string, serverNowReceivedAt: number) {
  const serverTimestamp = Date.parse(serverNow);

  return MeetingSchedule.superRefine((values, context) => {
    const scheduledTimestamp = Date.parse(values.scheduledAt);
    const currentServerTimestamp =
      serverTimestamp + (Date.now() - serverNowReceivedAt);

    if (
      !Number.isFinite(scheduledTimestamp) ||
      scheduledTimestamp <= currentServerTimestamp
    ) {
      context.addIssue({
        code: "custom",
        path: ["scheduledAt"],
        message: "Choose a future date and time.",
      });
    }
  });
}

function localDate(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function MeetingFormScreen() {
  const tenantId = useTenantStore((state) => state.tenant?.id);
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: ["edir-workspace", tenantId],
    queryFn: () => loadEdirData(tenantId!),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspaceId = data?.workspace?.workspaceId;

  async function save(values: MeetingFormValues) {
    if (!tenantId || !workspaceId || !data?.actions?.manageMeetings) {
      Toast.show({
        type: "error",
        text1: "You cannot schedule meetings in this workspace.",
      });
      return;
    }

    setSaving(true);
    try {
      const result = await scheduleMeeting(tenantId, workspaceId, values);
      await queryClient.invalidateQueries({
        queryKey: ["edir-meetings", tenantId, workspaceId],
      });
      Toast.show({
        type: "success",
        text1: "Meeting scheduled",
        text2: `${result.recipientsQueued} SMS notifications queued.`,
      });
      router.back();
    } catch (saveError) {
      Toast.show({
        type: "error",
        text1: "Could not schedule meeting",
        text2: getErrorMessage(saveError, "Please try again."),
      });
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (
    !tenantId ||
    error ||
    !workspaceId ||
    !data?.actions?.manageMeetings ||
    !data.serverNow ||
    !data.serverNowReceivedAt ||
    !Number.isFinite(Date.parse(data.serverNow))
  ) {
    return (
      <View style={{ flex: 1 }}>
        <Header title="Schedule EDIR meeting" />
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            padding: 24,
          }}
        >
          <Text disableTranslation>
            {!tenantId
              ? "Select an EDIR organization to schedule a meeting."
              : !data?.actions?.manageMeetings
                ? "You do not have permission to schedule meetings."
                : error instanceof Error
                  ? error.message
                  : !data.serverNow ||
                      !data.serverNowReceivedAt ||
                      !Number.isFinite(Date.parse(data.serverNow))
                    ? "The current server time could not be loaded. Please try again."
                    : "The EDIR workspace could not be loaded."}
          </Text>
          <Text disableTranslation onPress={() => router.back()}>
            Return to meetings
          </Text>
        </View>
      </View>
    );
  }

  const minScheduledDate = localDate(data.serverNow);
  const fields = meetingFields.map((field) =>
    field.name === "scheduledAt"
      ? {
          ...field,
          props: {
            ...field.props,
            minDate: minScheduledDate,
            serverNow: data.serverNow,
            serverNowReceivedAt: data.serverNowReceivedAt,
          },
        }
      : field,
  );

  return (
    <FormWrapper<MeetingFormValues>
      headerTitle="Schedule EDIR meeting"
      defaultValues={defaultValues}
      schema={meetingScheduleSchema(data.serverNow, data.serverNowReceivedAt)}
      fields={fields}
      buttonTitle="Schedule meeting"
      cancelButtonTitle="Cancel"
      onCancel={() => router.back()}
      submitButtonPosition="footer"
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
    />
  );
}
