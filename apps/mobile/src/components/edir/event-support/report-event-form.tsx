import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import {
  DatePicker,
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { formatLabel, type EventMembership } from "./events-support-model";
import { DateField } from "../../equb/collection/collection-payment-form";

type ReportEventValues = {
  membershipId: string;
  subjectUserId: string;
  dateOfDeath: string;
  description: string;
};

export function ReportEventForm({
  memberships,
  onSubmit,
}: {
  memberships: EventMembership[];
  onSubmit: (input: {
    membershipId: string;
    subjectUserId: string;
    dateOfDeath: string;
    description?: string;
  }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const selectedMemberId = memberships[0]?.membershipId ?? "";
  const selectedMember = memberships[0];

  const fields: FieldConfig<ReportEventValues>[] = [
    {
      name: "membershipId",
      element: StaticSelect,
      props: {
        label: "EDIR member",
        placeholder: "Select an EDIR member",
        headerTitle: "Select an EDIR member",
        options: memberships.map((member) => ({
          value: member.membershipId,
          label: `${member.memberNumber} · ${member.memberName}`,
        })),
        menuSearch: {
          enabled: true,
          placeholder: "Search EDIR members",
          filterKey: "value",
        },
      },
    },
    ...memberships.map((member) => ({
      name: "subjectUserId" as const,
      element: StaticSelect,
      props: {
        label: "Person affected",
        placeholder: "Select the person affected",
        headerTitle: "Select the person affected",
        options: member.people.map((person) => ({
          value: person.userId,
          label: `${person.name} · ${formatLabel(person.relationship)}`,
        })),
      },
      dependsOn: "membershipId" as const,
      showIf: (membershipId: unknown) => membershipId === member.membershipId,
    })),
    {
      name: "dateOfDeath",
      element: DateField,
      props: {
        label: "Date of death",
        placeholder: "YYYY-MM-DD",
        mode: textInputMode.OUTLINE,
        accessibilityLabel: "Date of death",
      },
    },
    {
      name: "description",
      element: TextArea,
      props: {
        label: "Description (optional)",
        mode: textInputMode.OUTLINE,
        numberOfLines: 4,
        maxLength: 2000,
      },
    },
  ];

  const reportEvent = async (values: ReportEventValues) => {
    setError("");
    const parsed = EdirValidation.BenefitDeathEventCreate.safeParse(values);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Review the event details.");
      return;
    }

    setSaving(true);
    try {
      await onSubmit(parsed.data);
      closeBottomSheet();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not record the member event.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="flex-1 px-1 pb-4">
      <FormWrapper<ReportEventValues>
        headerTitle="Record member event"
        headerShown={false}
        defaultValues={{
          membershipId: selectedMemberId,
          subjectUserId: selectedMember?.people[0]?.userId ?? "",
          dateOfDeath: "",
          description: "",
        }}
        schema={EdirValidation.BenefitDeathEventCreate}
        fields={fields}
        bottomElement={
          error ? (
            <Text disableTranslation style={{ color: colors.error }}>
              {error}
            </Text>
          ) : undefined
        }
        buttonTitle="Record event"
        cancelButtonTitle="Cancel"
        onCancel={closeBottomSheet}
        submitButtonPosition="footer"
        loading={saving}
        disabled={saving || !memberships.length}
        onSubmit={(values) => void reportEvent(values)}
        onSuccess={() => {}}
        onError={() => {}}
      />
    </View>
  );
}
