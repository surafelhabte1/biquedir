import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState, type ComponentProps } from "react";
import type { EnrichedTextInputInstance } from "react-native-enriched-html";
import { View } from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { z } from "zod";
import { loadMeetingData, createGovernanceDecision } from "../data";
import { DateField } from "../date-field";
import { formatWeekdayDate } from "../contributions/types";
import { Text } from "@/src/components/ui/text";
import { GovernanceDecisionCreate } from "../../../../../../packages/validation/src/edir";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { DecisionDetailsField } from "./decision-details-field";
import { decisionTypeLabel } from "../meeting/meeting-labels";
import { monthDay } from "../meeting/meeting-ui";
import { PillSelectField } from "../meeting/meeting-form-fields";
import { scale } from "react-native-size-matters";

type DecisionValues = {
  meetingId: string;
  decisionType: string;
  decisionText: string;
  effectiveDate: string;
};

// Same rules as GovernanceDecisionCreate, with messages that say what to fix.
const decisionSchema = GovernanceDecisionCreate.extend({
  meetingId: z
    .union([z.literal(""), z.uuid()], {
      error: translateKey(en.edir.governance.meetingInvalid),
    })
    .optional(),
  decisionType: z
    .string()
    .trim()
    .min(2, translateKey(en.edir.governance.decisionTypeRequired))
    .max(120, translateKey(en.edir.governance.decisionTypeRequired)),
  decisionText: z
    .string()
    .trim()
    .min(1, translateKey(en.edir.governance.decisionTextRequired))
    .min(3, translateKey(en.edir.governance.decisionTextTooShort))
    .max(10000, translateKey(en.edir.governance.decisionTextTooLong)),
  effectiveDate: z
    .union([z.literal(""), z.iso.date()], {
      error: translateKey(en.edir.governance.effectiveDateInvalid),
    })
    .optional(),
});

const defaultValues: DecisionValues = {
  meetingId: "",
  decisionType: "GENERAL",
  decisionText: "",
  effectiveDate: "",
};

function localDay(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function nextDay(day: string) {
  if (!day) return undefined;
  const [year, month, date] = day.split("-").map(Number);
  return localDay(new Date(year, month - 1, date + 1, 12).toISOString());
}

function EthiopianDateField(props: ComponentProps<typeof DateField>) {
  const { colors } = useTheme();

  return (
    <View>
      <DateField {...props} compact />
      {props.value ? (
        <Text
          disableTranslation
          variant="bodySmall"
          style={{
            color: props.error ? colors.error : colors.primary,
            fontSize: scale(11),
            fontWeight: "600",
            marginTop: 6,
          }}
        >
          = {formatWeekdayDate(props.value)}
        </Text>
      ) : null}
    </View>
  );
}

export function GovernanceDecisionForm({
  tenantId,
  workspaceId,
  canReadMeetings,
  initialMeetingId = "",
  onSaved,
}: {
  tenantId: string;
  workspaceId: string;
  canReadMeetings: boolean;
  initialMeetingId?: string;
  onSaved?: () => void;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const decisionEditorRef = useRef<EnrichedTextInputInstance>(null);
  const decisionTypeOptions = [
    { value: "GENERAL", label: decisionTypeLabel("GENERAL") },
    { value: "RESOLUTION", label: decisionTypeLabel("RESOLUTION") },
    { value: "POLICY", label: decisionTypeLabel("POLICY") },
    { value: "FINANCIAL", label: decisionTypeLabel("FINANCIAL") },
    { value: "MEMBERSHIP", label: decisionTypeLabel("MEMBERSHIP") },
    { value: "OTHER", label: decisionTypeLabel("OTHER") },
  ];
  const meetingsQuery = useQuery({
    queryKey: ["edir-meetings", tenantId, workspaceId],
    queryFn: () => loadMeetingData(tenantId, workspaceId),
    enabled: canReadMeetings,
    retry: false,
  });
  // A meeting decision takes effect after the meeting day.
  const [selectedMeetingId, setSelectedMeetingId] = useState(initialMeetingId);
  const meetingDay = (meetingId: string) => {
    const scheduledAt = meetingsQuery.data?.meetings.find(
      (meeting) => meeting.meetingId === meetingId,
    )?.scheduledAt;
    return scheduledAt ? localDay(scheduledAt) : "";
  };
  const effectiveMinDate = selectedMeetingId
    ? nextDay(meetingDay(selectedMeetingId))
    : undefined;
  const schema = decisionSchema.superRefine((values, context) => {
    const day = values.meetingId ? meetingDay(values.meetingId) : "";
    if (day && values.effectiveDate && values.effectiveDate <= day) {
      context.addIssue({
        code: "custom",
        path: ["effectiveDate"],
        message: translateKey(en.edir.governance.effectiveAfterMeeting),
      });
    }
  });
  const meetingFields: FieldConfig<DecisionValues>[] = [
    ...(canReadMeetings && !initialMeetingId
      ? [
          {
            name: "meetingId" as const,
            className: "mb-4",
            element: StaticSelect,
            props: {
              label: translateKey(en.edir.governance.meetingOptional),
              hint: translateKey(en.edir.meeting.leaveEmptyForGeneral),
              menuSearch: true,
              placeholder: meetingsQuery.isLoading
                ? translateKey(en.edir.governance.loadingMeetings)
                : translateKey(en.edir.governance.generalDecision),
              options: [
                {
                  value: "",
                  label: translateKey(en.edir.governance.generalDecision),
                },
                ...(meetingsQuery.data?.meetings.map((meeting) => ({
                  value: meeting.meetingId,
                  label: meeting.scheduledAt
                    ? `${meeting.title} · ${monthDay(meeting.scheduledAt)}`
                    : meeting.title,
                })) ?? []),
              ],
            },
          },
        ]
      : []),
    {
      name: "decisionType",
      className: "mb-4",
      element: PillSelectField,
      props: {
        label: translateKey(en.edir.governance.decisionType),
        options: decisionTypeOptions,
        small: true,
      },
    },
    {
      name: "decisionText",
      className: "mb-4",
      element: DecisionDetailsField,
      props: {
        label: translateKey(en.edir.governance.decisionDetails),
        editorRef: decisionEditorRef,
        disabled: saving,
      },
    },
    {
      name: "effectiveDate",
      element: EthiopianDateField,
      props: {
        label: translateKey(en.edir.governance.effectiveDateOptional),
        minDate: effectiveMinDate,
      },
    },
  ];

  async function save(values: DecisionValues) {
    if (saving || !decisionEditorRef.current) return;
    setSaving(true);
    try {
      // Form validation checks visible text; persist HTML to retain formatting.
      const decisionText = await decisionEditorRef.current.getHTML();
      if (decisionText.length > 10000) {
        throw new Error(
          translateKey(en.edir.governance.richText.detailsTooLong),
        );
      }
      const { meetingId, effectiveDate, ...details } = values;
      await createGovernanceDecision(tenantId, workspaceId, {
        ...details,
        decisionText,
        ...(meetingId ? { meetingId } : {}),
        ...(effectiveDate ? { effectiveDate } : {}),
      });
      await queryClient.invalidateQueries({
        queryKey: ["edir-governance", tenantId, workspaceId],
      });
      Toast.show({
        type: "success",
        text1: translateKey(en.edir.governance.decisionRecorded),
      });
      if (onSaved) onSaved();
      else router.back();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.governance.couldNotRecordDecision),
        text2: getErrorMessage(
          error,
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

  if (canReadMeetings && meetingsQuery.isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }
  if (canReadMeetings && meetingsQuery.isError) {
    return (
      <View style={styles.center}>
        <Text disableTranslation>
          {meetingsQuery.error instanceof Error
            ? meetingsQuery.error.message
            : translateKey(en.edir.governance.meetingOptionsCouldNotBeLoaded)}
        </Text>
      </View>
    );
  }

  return (
    <FormWrapper<DecisionValues>
      headerTitle={translateKey(en.edir.governance.recordMeetingDecision)}
      // In a sheet (onSaved given) the sheet has the title; as a screen it
      // gets a header with a back arrow.
      headerShown={!onSaved}
      backInHeader={!onSaved}
      backgroundColor={onSaved ? undefined : colors.background}
      defaultValues={{ ...defaultValues, meetingId: initialMeetingId }}
      schema={schema}
      onValuesChange={(values) => {
        if ((values.meetingId ?? "") !== selectedMeetingId)
          setSelectedMeetingId(values.meetingId ?? "");
      }}
      fields={meetingFields}
      buttonTitle={translateKey(en.edir.governance.saveDecision)}
      submitButtonPosition="footer"
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
    />
  );
}

const styles = {
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  } as const,
};
