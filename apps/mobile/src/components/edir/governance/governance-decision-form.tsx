import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { ActivityIndicator } from "react-native-paper";
import { z } from "zod";
import { loadMeetingData, createGovernanceDecision } from "../data";
import { DateField } from "../date-field";
import { Text } from "@/src/components/ui/text";
import { GovernanceDecisionCreate } from "../../../../../../packages/validation/src/edir";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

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

export function GovernanceDecisionForm({
  tenantId,
  workspaceId,
  canReadMeetings,
}: {
  tenantId: string;
  workspaceId: string;
  canReadMeetings: boolean;
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const meetingsQuery = useQuery({
    queryKey: ["edir-meetings", tenantId, workspaceId],
    queryFn: () => loadMeetingData(tenantId, workspaceId),
    enabled: canReadMeetings,
    retry: false,
  });
  const meetingFields: FieldConfig<DecisionValues>[] = [
    ...(canReadMeetings
      ? [
          {
            name: "meetingId" as const,
            element: StaticSelect,
            props: {
              label: translateKey(en.edir.governance.meetingOptional),
              placeholder: meetingsQuery.isLoading
                ? "Loading meetings"
                : "General decision",
              options: [
                { value: "", label: translateKey(en.edir.governance.generalDecision) },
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
      element: TextInput,
      props: {
        label: translateKey(en.edir.governance.decisionType),
        mode: textInputMode.OUTLINE,
        maxLength: 120,
      },
    },
    {
      name: "decisionText",
      element: TextArea,
      props: {
        label: translateKey(en.edir.governance.decisionDetails),
        mode: textInputMode.OUTLINE,
        maxLength: 10000,
        numberOfLines: 5,
      },
    },
    {
      name: "effectiveDate",
      element: DateField,
      props: { label: translateKey(en.edir.governance.effectiveDateOptional) },
    },
  ];

  async function save(values: DecisionValues) {
    setSaving(true);
    try {
      const { meetingId, effectiveDate, ...details } = values;
      await createGovernanceDecision(tenantId, workspaceId, {
        ...details,
        ...(meetingId ? { meetingId } : {}),
        ...(effectiveDate ? { effectiveDate } : {}),
      });
      await queryClient.invalidateQueries({
        queryKey: ["edir-governance", tenantId, workspaceId],
      });
      Toast.show({ type: "success", text1: translateKey(en.edir.governance.decisionRecorded) });
      router.back();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.governance.couldNotRecordDecision),
        text2: getErrorMessage(error, translateKey(en.edir.governance.pleaseTryAgain, "edir.governance.pleaseTryAgain")),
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
      defaultValues={defaultValues}
      schema={decisionSchema}
      fields={meetingFields}
      buttonTitle={translateKey(en.edir.governance.saveDecision)}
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

const styles = {
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  } as const,
};
