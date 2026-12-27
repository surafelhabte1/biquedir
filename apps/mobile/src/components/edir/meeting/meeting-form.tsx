import i18n from "@/i18n";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { useTenantStore } from "@/src/store/tenant.store";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Index as Header } from "@/src/components/common/header";
import { ActivityIndicator } from "react-native-paper";
import { View } from "react-native";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import {
  loadEdirData,
  loadMembershipDirectoryPage,
  scheduleMeeting,
} from "../data";
import { DateTimeField } from "../date-time-field";
import { MapPin } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import {
  BoxTextField,
  InvitedMembersField,
  MeetingTypeField,
  NotifyMembersField,
} from "./meeting-form-fields";
import { Text } from "@/src/components/ui/text";
import { useRef, useState } from "react";
import type { EnrichedTextInputInstance } from "react-native-enriched-html";
import { MeetingSchedule } from "../../../../../../packages/validation/src/edir";
import en from "@/i18n/locales/en.json";
import { z } from "zod";
import { translateKey } from "@/i18n/translationUtil";
import { DecisionDetailsField } from "../governance/decision-details-field";

type MeetingFormValues = {
  title: string;
  meetingType: "GENERAL_ASSEMBLY" | "COMMITTEE" | "SPECIAL" | "OTHER";
  scheduledAt: string;
  location: string;
  agenda: string;
  notifyMembers: boolean;
  membershipIds: string[];
};

const meetingFields: FieldConfig<MeetingFormValues>[] = [
  {
    name: "title",
    className: "mb-4",
    element: BoxTextField,
    props: {
      label: translateKey(en.edir.meeting.meetingTitle),
      placeholder: translateKey(en.edir.meeting.titlePlaceholder),
      maxLength: 200,
    },
  },
  {
    name: "meetingType",
    className: "mb-4",
    element: MeetingTypeField,
    props: { label: translateKey(en.edir.meeting.meetingType) },
  },
  {
    name: "scheduledAt",
    className: "mb-4",
    element: DateTimeField,
    props: {
      label: translateKey(en.edir.meeting.dateAndTime),
      compact: true,
      helper: translateKey(en.edir.meeting.chooseAFutureDateAndTime),
    },
  },
  {
    name: "location",
    className: "mb-4",
    element: BoxTextField,
    props: {
      label: translateKey(en.edir.meeting.locationOptional),
      placeholder: translateKey(en.edir.meeting.locationPlaceholder),
      icon: MapPin,
      maxLength: 300,
    },
  },
  {
    name: "agenda",
    className: "mb-4",
    element: DecisionDetailsField,
    props: {
      label: translateKey(en.edir.meeting.agendaOptional),
      placeholder: translateKey(en.edir.meeting.agendaPlaceholder),
    },
  },
  {
    name: "membershipIds",
    className: "mb-4",
    element: InvitedMembersField,
    props: { label: translateKey(en.edir.meeting.invitedMembers), members: [] },
  },
  {
    name: "notifyMembers",
    element: NotifyMembersField,
    props: {},
  },
];

const defaultValues: MeetingFormValues = {
  title: "",
  meetingType: "GENERAL_ASSEMBLY",
  scheduledAt: "",
  location: "",
  agenda: "",
  notifyMembers: true,
  membershipIds: [],
};

function meetingScheduleSchema(serverNow: string, serverNowReceivedAt: number) {
  const serverTimestamp = Date.parse(serverNow);

  // Same rules as MeetingSchedule, with messages that say what to fix.
  return MeetingSchedule.extend({
    title: z
      .string()
      .trim()
      .min(1, translateKey(en.edir.meeting.titleRequired))
      .min(2, translateKey(en.edir.meeting.titleTooShort))
      .max(200, translateKey(en.edir.meeting.titleTooLong)),
    meetingType: z.enum(["GENERAL_ASSEMBLY", "COMMITTEE", "SPECIAL", "OTHER"], {
      error: translateKey(en.edir.meeting.chooseMeetingTypeError),
    }),
    // Checked below so an empty or past value gets its own message.
    scheduledAt: z.string(),
    location: z
      .string()
      .trim()
      .max(300, translateKey(en.edir.meeting.locationTooLong))
      .optional()
      .default(""),
    membershipIds: z
      .array(z.uuid())
      .min(1, translateKey(en.edir.meeting.selectMembersToInvite))
      .max(20000)
      .refine(
        (ids) => new Set(ids).size === ids.length,
        translateKey(en.edir.meeting.duplicateMembers),
      ),
  }).superRefine((values, context) => {
    const scheduledTimestamp = Date.parse(values.scheduledAt);
    const currentServerTimestamp =
      serverTimestamp + (Date.now() - serverNowReceivedAt);

    if (!values.scheduledAt || !Number.isFinite(scheduledTimestamp)) {
      context.addIssue({
        code: "custom",
        path: ["scheduledAt"],
        message: translateKey(en.edir.meeting.dateTimeRequired),
      });
    } else if (scheduledTimestamp <= currentServerTimestamp) {
      context.addIssue({
        code: "custom",
        path: ["scheduledAt"],
        message: translateKey(en.edir.meeting.dateTimeInPast),
      });
    }

    if (values.agenda.length > 5000) {
      context.addIssue({
        code: "custom",
        path: ["agenda"],
        message: translateKey(en.edir.meeting.agendaTooLong),
      });
    }
  });
}

function localDate(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

async function loadActiveMeetingMembers(tenantId: string, workspaceId: string) {
  const pageSize = 20;
  const firstPage = await loadMembershipDirectoryPage(
    tenantId,
    workspaceId,
    1,
    pageSize,
    undefined,
    "ACTIVE",
  );
  const pageCount = Math.ceil(
    (firstPage.totalCount ?? firstPage.memberships.length) / pageSize,
  );
  const memberships = [...firstPage.memberships];

  for (let page = 2; page <= pageCount; page += 5) {
    const pages = await Promise.all(
      Array.from({ length: Math.min(5, pageCount - page + 1) }, (_, index) =>
        loadMembershipDirectoryPage(
          tenantId,
          workspaceId,
          page + index,
          pageSize,
          undefined,
          "ACTIVE",
        ),
      ),
    );
    memberships.push(...pages.flatMap((result) => result.memberships));
  }

  return { ...firstPage, memberships };
}

export function MeetingFormScreen() {
  const { colors } = useTheme();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const agendaEditorRef = useRef<EnrichedTextInputInstance>(null);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const { data, isLoading, error } = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const workspaceId = data?.workspace?.workspaceId;
  const membersQuery = useQuery({
    queryKey: ["edir-meeting-members", tenantId, workspaceId],
    queryFn: () => loadActiveMeetingMembers(tenantId!, workspaceId!),
    enabled: Boolean(tenantId && workspaceId),
    retry: false,
  });

  async function schedule(values: MeetingFormValues, agenda: string) {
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
      const result = await scheduleMeeting(tenantId, workspaceId, {
        ...values,
        agenda,
      });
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

    try {
      if (!agendaEditorRef.current) {
        throw new Error("The agenda editor is unavailable.");
      }
      const agenda = values.agenda.trim()
        ? await agendaEditorRef.current.getHTML()
        : "";
      if (agenda.length > 20000) {
        throw new Error(i18n.t(translateKey(en.edir.meeting.agendaTooLong)));
      }
      openConfirmationModal({
        title: i18n.t(
          translateKey(en.edir.meeting.confirmScheduleMeetingTitle),
        ),
        content: i18n.t(
          translateKey(en.edir.meeting.confirmScheduleMeetingDescription),
        ),
        okButtonText: i18n.t(translateKey(en.workspace.scheduleMeeting)),
        cancelButtonText: i18n.t(translateKey(en.common.cancel)),
        onOk: () => void schedule(values, agenda),
        onCancel: () => {},
      });
      openModal({
        content: <ConfirmationModal />,
        showLoadingSpin: false,
        widthPercent: 90,
      });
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
    }
  }

  if (isLoading || membersQuery.isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (
    !tenantId ||
    error ||
    membersQuery.error ||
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
    field.name === "membershipIds"
      ? {
          ...field,
          props: {
            ...field.props,
            members: (membersQuery.data?.memberships ?? []).map((member) => ({
              membershipId: member.membershipId,
              memberNumber: member.memberNumber,
              memberName: [
                member.person.givenName,
                member.person.fatherName,
                member.person.grandfatherName,
              ]
                .filter(Boolean)
                .join(" "),
            })),
          },
        }
      : field.name === "agenda"
        ? {
            ...field,
            props: {
              ...field.props,
              editorRef: agendaEditorRef,
              maxLength: 5000,
              disabled: saving,
            },
          }
        : field.name === "scheduledAt"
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
      backInHeader
      backgroundColor={colors.background}
      defaultValues={defaultValues}
      schema={meetingScheduleSchema(data.serverNow, data.serverNowReceivedAt)}
      fields={fields}
      bottomElement={<View style={{ marginBottom: 24 }} />}
      buttonTitle={translateKey(en.workspace.scheduleMeeting)}
      submitButtonPosition="footer"
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
    />
  );
}
