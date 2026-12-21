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
import { scale } from "react-native-size-matters";

type DecisionValues = {
  meetingId: string;
  decisionType: string;
  decisionText: string;
  effectiveDate: string;
};

const decisionSchema = GovernanceDecisionCreate.extend({
  meetingId: z.union([z.literal(""), z.uuid()]).optional(),
  effectiveDate: z.union([z.literal(""), z.iso.date()]).optional(),
});

const defaultValues: DecisionValues = {
  meetingId: "",
  decisionType: "",
  decisionText: "",
  effectiveDate: "",
};

function EthiopianDateField(props: ComponentProps<typeof DateField>) {
  const { colors } = useTheme();

  return (
    <View>
      <DateField {...props} />
      {props.value ? (
        <Text
          disableTranslation
          variant="bodySmall"
          style={{
            color: props.error ? colors.error : colors.onSurfaceVariant,
            fontSize: scale(12),
            fontWeight: "600",
            marginTop: 4,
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
  onCancel,
}: {
  tenantId: string;
  workspaceId: string;
  canReadMeetings: boolean;
  initialMeetingId?: string;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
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
  const meetingFields: FieldConfig<DecisionValues>[] = [
    ...(canReadMeetings && !initialMeetingId
      ? [
          {
            name: "meetingId" as const,
            element: StaticSelect,
            props: {
              label: translateKey(en.edir.governance.meetingOptional),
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
                  label: meeting.title,
                })) ?? []),
              ],
            },
          },
        ]
      : []),
    {
      name: "decisionType",
      element: StaticSelect,
      props: {
        label: translateKey(en.edir.governance.decisionType),
        placeholder: translateKey(en.edir.governance.selectDecisionType),
        options: decisionTypeOptions,
      },
    },
    {
      name: "decisionText",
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
      props: { label: translateKey(en.edir.governance.effectiveDateOptional) },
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
      headerShown={false}
      defaultValues={{ ...defaultValues, meetingId: initialMeetingId }}
      schema={decisionSchema}
      fields={meetingFields}
      buttonTitle={translateKey(en.edir.governance.saveDecision)}
      cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
      onCancel={onCancel ?? (() => router.back())}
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
