import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import { TextArea, textInputMode } from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import i18n from "@/i18n";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { isAxiosError } from "axios";
import { ArrowLeft } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { DateTimeField } from "../date-time-field";
import {
  formatLabel,
  type DeathEvent,
  type EventAssistance,
  type EventMembership,
} from "./events-support-model";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type ActivityType = (typeof EdirValidation.BenefitActivityTypes)[number];
type AssignmentFormValues = {
  assignments: {
    membershipId: string;
    role: "COORDINATOR" | "MEMBER";
  }[];
  activityType: ActivityType;
  scheduledDate: string;
  note: string;
};
type AssignmentPayload = Omit<AssignmentFormValues, "note"> & {
  note?: string;
};

function defaultScheduledDate() {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5, 0, 0);
  return date.toISOString();
}

function todayLocal() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function AssignObligationHeader({
  event,
  onBack,
}: {
  event: DeathEvent;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View className="flex-row items-center gap-3 px-1">
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={translateKey(en.edir.eventsupport.backToEventDetails)}
        onPress={onBack}
        className="h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.surfaceVariant }}
      >
        <ArrowLeft size={20} color={colors.onSurface} />
      </TouchableOpacity>
      <View className="flex-1">
        <Text
          disableTranslation
          className="text-base"
          style={{
            color: colors.onSurface,
            fontFamily: "PlusJakartaSansSemiBold",
          }}
        >
          {translateKey(en.edir.eventsupport.assignObligation)}
        </Text>
        <Text
          disableTranslation
          className="text-sm"
          style={{ color: colors.onSurfaceVariant }}
        >
          {translateKey(en.edir.eventsupport.for, "edir.eventsupport.for")} {event.subjectName}
        </Text>
      </View>
    </View>
  );
}

export function AssignObligationForm({
  event,
  memberships,
  assistance,
  onBack,
  onSubmit,
}: {
  event: DeathEvent;
  memberships: EventMembership[];
  assistance: EventAssistance[];
  onBack: () => void;
  onSubmit: (input: AssignmentPayload) => Promise<void>;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [saving, setSaving] = useState(false);
  const eligibleMemberships = memberships.filter(
    (member) => member.membershipId !== event.membershipId,
  );
  const fields: FieldConfig<AssignmentFormValues>[] = [
    {
      name: "activityType",
      element: StaticSelect,
      props: {
        label: translateKey(en.edir.eventsupport.activity, "edir.eventsupport.activity"),
        placeholder: translateKey(en.edir.eventsupport.selectAnActivity),
        headerTitle: translateKey(en.edir.eventsupport.selectAnActivity),
        options: EdirValidation.BenefitActivityTypes.map((value) => ({
          value,
          label: value === "TRANSPORT" ? "Transportation" : formatLabel(value),
        })),
      },
    },
    ...EdirValidation.BenefitActivityTypes.map((activityType) => ({
      name: "assignments.0.membershipId" as const,
      element: StaticSelect,
      props: {
        label: translateKey(en.equb.member.member),
        placeholder: translateKey(en.edir.eventsupport.selectAMember),
        headerTitle: translateKey(en.edir.eventsupport.selectAMember),
        options: eligibleMemberships
          .filter(
            (member) =>
              !assistance.some(
                (assignment) =>
                  assignment.eventId === event.eventId &&
                  assignment.activityType === activityType &&
                  assignment.membershipId === member.membershipId,
              ),
          )
          .map((member) => ({
            value: member.membershipId,
            label: `#${member.memberNumber} · ${member.memberName}`,
          })),
        menuSearch: {
          enabled: true,
          placeholder: translateKey(en.members.searchByMemberNameOrNumber),
          filterKey: "title",
        },
      },
      dependsOn: "activityType" as const,
      showIf: (value: unknown) => value === activityType,
    })),
    {
      name: "assignments.0.role",
      element: StaticSelect,
      props: {
        label: translateKey(en.common.role),
        placeholder: translateKey(en.edir.eventsupport.selectARole),
        options: [
          { value: "MEMBER", label: translateKey(en.equb.member.member) },
          { value: "COORDINATOR", label: translateKey(en.edir.eventsupport.coordinator, "edir.eventsupport.coordinator") },
        ],
      },
    },
    {
      name: "scheduledDate",
      element: DateTimeField,
      props: {
        label: translateKey(en.edir.eventsupport.activityDateAndTime),
        minDate: todayLocal(),
      },
    },
    {
      name: "note",
      element: TextArea,
      props: {
        label: translateKey(en.edir.eventsupport.activityNoteRequiredForOther),
        mode: textInputMode.OUTLINE,
        numberOfLines: 3,
        maxLength: 500,
      },
    },
  ];

  const assignObligation = async (values: AssignmentFormValues) => {
    const parsed = EdirValidation.BenefitAssistanceCreate.safeParse(values);
    if (!parsed.success) {
      Toast.show({
        type: "error",
        text1: translateKey(en.auth.login.error.title, "auth.login.error.title"),
        text2: parsed.error.issues[0]?.message ?? "Review the assignment details.",
      });
      return;
    }
    if (Date.parse(parsed.data.scheduledDate) <= Date.now()) {
      Toast.show({
        type: "error",
        text1: translateKey(en.auth.login.error.title, "auth.login.error.title"),
        text2: translateKey(en.edir.eventsupport.chooseAnActivityDateAndTimeThatIsNowOrLater),
      });
      return;
    }

    setSaving(true);
    try {
      await onSubmit(parsed.data);
      closeBottomSheet();
    } catch (submitError) {
      if (!isAxiosError(submitError)) {
        Toast.show({
          type: "error",
          text1: translateKey(en.auth.login.error.title, "auth.login.error.title"),
          text2: getErrorMessage(submitError, translateKey(en.edir.eventsupport.couldNotAssignTheActivity)),
        });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="flex-1 px-1 pb-4">
      <FormWrapper<AssignmentFormValues>
        headerTitle={translateKey(en.edir.eventsupport.assignObligation)}
        headerShown={false}
        defaultValues={{
          assignments: [{ membershipId: "", role: "MEMBER" }],
          activityType: "COOKING",
          scheduledDate: defaultScheduledDate(),
          note: "",
        }}
        schema={EdirValidation.BenefitAssistanceCreate}
        fields={fields}
        topElement={
          <Text
            disableTranslation
            className="rounded-xl p-3 text-sm"
            style={{
              backgroundColor: colors.surfaceVariant,
              color: colors.onSurfaceVariant,
            }}
          >
            {translateKey(
              en.edir.eventsupport.selectAMemberToHelpTheHouseholdOf,
            )} {event.subjectName}
            {i18n.t(
              translateKey(en.edir.eventsupport.theAffectedHouseholdIsExcluded),
            )}
          </Text>
        }
        buttonTitle={translateKey(en.edir.eventsupport.assignActivity)}
        cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
        onCancel={onBack}
        submitButtonPosition="footer"
        loading={saving}
        disabled={saving || !eligibleMemberships.length}
        onSubmit={(values) => void assignObligation(values)}
        onSuccess={() => {}}
        onError={() => {}}
      />
    </View>
  );
}
