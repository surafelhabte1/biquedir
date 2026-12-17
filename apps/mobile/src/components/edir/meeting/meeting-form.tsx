import i18n from "@/i18n";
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
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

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
      label: translateKey(en.edir.meeting.meetingTitle),
      mode: textInputMode.OUTLINE,
      maxLength: 200,
    },
  },
  {
    name: "meetingType",
    element: StaticSelect,
    props: {
      label: translateKey(en.edir.meeting.meetingType),
      placeholder: translateKey(en.edir.meeting.chooseMeetingType),
      options: [
        {
          value: "GENERAL_ASSEMBLY",
          label: translateKey(en.edir.meeting.generalAssembly),
        },
        {
          value: "COMMITTEE",
          label: translateKey(
            en.edir.meeting.committee,
            "edir.meeting.committee",
          ),
        },
        {
          value: "SPECIAL",
          label: translateKey(en.edir.meeting.specialMeeting),
        },
        {
          value: "OTHER",
          label: translateKey(en.edir.meeting.other, "edir.meeting.other"),
        },
      ],
    },
  },
  {
    name: "scheduledAt",
    element: DateTimeField,
    props: { label: translateKey(en.edir.meeting.dateAndTime) },
  },
  {
    name: "location",
    element: TextInput,
    props: {
      label: translateKey(en.edir.meeting.locationOptional),
      mode: textInputMode.OUTLINE,
      maxLength: 300,
    },
  },
  {
    name: "agenda",
    element: TextArea,
    props: {
      label: translateKey(en.edir.meeting.agendaOptional),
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
      label: translateKey(
        en.edir.meeting.queueSmsNotificationsForMembersWithAPhoneNumber,
      ),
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
        message: translateKey(en.edir.meeting.chooseAFutureDateAndTime),
      });
    }
  });
}

function localDate(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function MeetingFormScreen() {
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspaceId = data?.workspace?.workspaceId;

  async function save(values: MeetingFormValues) {
    if (!tenantId || !workspaceId || !data?.actions?.manageMeetings) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.edir.meeting.youCannotScheduleMeetingsInThisWorkspace,
        ),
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
        text1: translateKey(en.edir.meeting.meetingScheduled),
        text2: i18n.t(translateKey(en.edir.valueSMSNotificationsQueued), {
          value0: result.recipientsQueued,
        }),
      });
      router.back();
    } catch (saveError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.meeting.couldNotScheduleMeeting),
        text2: getErrorMessage(
          saveError,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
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
        <Header title={translateKey(en.edir.meeting.scheduleEdirMeeting)} />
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
              ? translateKey(
                  en.edir.meeting.selectAnEdirOrganizationToScheduleAMeeting,
                )
              : !data?.actions?.manageMeetings
                ? translateKey(
                    en.edir.meeting.youDoNotHavePermissionToScheduleMeetings,
                  )
                : error instanceof Error
                  ? error.message
                  : !data.serverNow ||
                      !data.serverNowReceivedAt ||
                      !Number.isFinite(Date.parse(data.serverNow))
                    ? translateKey(
                        en.edir.meeting
                          .theCurrentServerTimeCouldNotBeLoadedPleaseTryAgain,
                      )
                    : translateKey(
                        en.edir.governance.theEdirWorkspaceCouldNotBeLoaded,
                      )}
          </Text>
          <Text disableTranslation onPress={() => router.back()}>
            {translateKey(en.edir.meeting.returnToMeetings)}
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
      headerTitle={translateKey(en.edir.meeting.scheduleEdirMeeting)}
      defaultValues={defaultValues}
      schema={meetingScheduleSchema(data.serverNow, data.serverNowReceivedAt)}
      fields={fields}
      buttonTitle={translateKey(en.workspace.scheduleMeeting)}
      cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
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
