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
import { Text } from "@/src/components/ui/text";
import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { ArrowLeft } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Checkbox, useTheme } from "react-native-paper";
import { z } from "zod";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { DateTimeField } from "../date-time-field";
import { useBenefitMemberSearch } from "./events-support-data";
import { PenaltyMemberSelectionScreen } from "@/src/components/edir/contributions/penalty-member-selection-screen";
import {
  formatLabel,
  type DeathEvent,
  type EventAssistance,
} from "./events-support-model";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { addisCalendarDate } from "../../../../../../packages/validation/src/shared/time";

type ActivityType = (typeof EdirValidation.BenefitActivityTypes)[number];
type AssignmentRole = "COORDINATOR" | "MEMBER";
type AssignmentFormValues = {
  activityType: ActivityType;
  scheduledDate: string;
  note: string;
  role: AssignmentRole;
};
type AssignmentPayload = z.infer<typeof EdirValidation.BenefitAssistanceCreate>;

function defaultScheduledDate(minDate?: string) {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5, 0, 0);
  const localDate = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
  if (minDate && localDate < minDate) {
    const nextDate = new Date(`${minDate}T09:00:00`);
    if (nextDate.getTime() <= Date.now()) {
      return new Date(Date.now() + 60 * 60 * 1000).toISOString();
    }
    return nextDate.toISOString();
  }
  return date.toISOString();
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
        accessibilityLabel={translateKey(
          en.edir.eventsupport.backToEventDetails,
        )}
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
          {translateKey(en.edir.eventsupport.for, "edir.eventsupport.for")}{" "}
          {event.subjectName}
        </Text>
      </View>
    </View>
  );
}

export function AssignObligationForm({
  event,
  tenantId,
  workspaceId,
  serverDate,
  assistance,
  onBack,
  onSubmit,
  editAssignment,
  onUpdate,
}: {
  event: DeathEvent;
  tenantId: string;
  workspaceId: string;
  serverDate?: string;
  assistance: EventAssistance[];
  onBack: () => void;
  onSubmit: (input: AssignmentPayload) => Promise<void>;
  editAssignment?: EventAssistance;
  onUpdate?: (input: {
    activityType: ActivityType;
    scheduledDate: string;
    note?: string;
    role: "COORDINATOR" | "MEMBER";
  }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [saving, setSaving] = useState(false);
  const validServerDate = z.iso.date().safeParse(serverDate).success;
  const [showMemberSelection, setShowMemberSelection] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [memberPage, setMemberPage] = useState(1);
  const [activityType, setActivityType] = useState<ActivityType>("COOKING");
  const [selectedAssignments, setSelectedAssignments] = useState<
    Record<
      string,
      {
        membershipId: string;
        memberNumber: string;
        memberName: string;
        role?: "COORDINATOR" | "MEMBER";
      }
    >
  >({});
  useEffect(() => {
    if (!editAssignment) return;
    setActivityType(
      EdirValidation.BenefitActivityTypes.includes(
        editAssignment.activityType as ActivityType,
      )
        ? (editAssignment.activityType as ActivityType)
        : "COOKING",
    );
    setSelectedAssignments({
      [editAssignment.membershipId]: {
        membershipId: editAssignment.membershipId,
        memberNumber: editAssignment.memberNumber,
        memberName: editAssignment.memberName,
        role: editAssignment.assignmentRole ?? "MEMBER",
      },
    });
  }, [editAssignment]);
  const memberSearchQuery = useBenefitMemberSearch(
    tenantId,
    workspaceId,
    debouncedSearch,
    memberPage,
  );
  const memberResults = memberSearchQuery.data?.memberships ?? [];
  const totalMemberPages = Math.max(
    1,
    Math.ceil((memberSearchQuery.data?.total ?? 0) / 5),
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setMemberPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setSelectedAssignments((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([membershipId]) =>
            !assistance.some(
              (assignment) =>
                assignment.eventId === event.eventId &&
                assignment.activityType === activityType &&
                assignment.membershipId === membershipId,
            ),
        ),
      ),
    );
  }, [activityType, assistance, event.eventId]);

  const eligibleResults = memberResults.filter(
    (member) =>
      member.membershipId !== event.membershipId &&
      !assistance.some(
        (assignment) =>
          assignment.eventId === event.eventId &&
          assignment.activityType === activityType &&
          assignment.membershipId === member.membershipId,
      ),
  );

  const toggleMember = (member: (typeof memberResults)[number]) => {
    setSelectedAssignments((current) => {
      const next = { ...current };
      if (next[member.membershipId]) {
        delete next[member.membershipId];
      } else {
        next[member.membershipId] = {
          membershipId: member.membershipId,
          memberNumber: member.memberNumber,
          memberName: member.memberName,
        };
      }
      return next;
    });
  };

  const assignmentFieldsSchema = z
    .strictObject({
      activityType: z.enum(EdirValidation.BenefitActivityTypes),
      scheduledDate: z.iso.datetime({ offset: true }),
      note: z.string().trim().max(500),
      role: z.enum(["COORDINATOR", "MEMBER"]),
    })
    .superRefine((values, context) => {
      if (
        validServerDate &&
        serverDate &&
        addisCalendarDate(new Date(values.scheduledDate)) < serverDate
      ) {
        context.addIssue({
          code: "custom",
          path: ["scheduledDate"],
          message: translateKey(
            en.edir.eventsupport.chooseAnActivityDateAndTimeThatIsNowOrLater,
          ),
        });
      }
      if (values.activityType === "OTHER" && !values.note) {
        context.addIssue({
          code: "custom",
          path: ["note"],
          message: "Describe the other activity.",
        });
      }
    });

  const fields: FieldConfig<AssignmentFormValues>[] = [
    {
      name: "activityType",
      element: StaticSelect,
      props: {
        label: translateKey(
          en.edir.eventsupport.activity,
          "edir.eventsupport.activity",
        ),
        placeholder: translateKey(en.edir.eventsupport.selectAnActivity),
        headerTitle: translateKey(en.edir.eventsupport.selectAnActivity),
        options: EdirValidation.BenefitActivityTypes.map((value) => ({
          value,
          label: value === "TRANSPORT" ? "Transportation" : formatLabel(value),
        })),
      },
    },
    ...(editAssignment
      ? [
          {
            name: "role" as const,
            element: StaticSelect,
            props: {
              label: translateKey(en.common.role),
              placeholder: translateKey(en.edir.eventsupport.selectARole),
              headerTitle: translateKey(en.common.role),
              options: [
                {
                  value: "COORDINATOR",
                  label: translateKey(en.edir.eventsupport.coordinator),
                },
                {
                  value: "MEMBER",
                  label: translateKey(en.equb.member.member),
                },
              ],
            },
          },
        ]
      : []),
    {
      name: "scheduledDate",
      element: DateTimeField,
      props: {
        label: translateKey(en.edir.eventsupport.activityDateAndTime),
        minDate: validServerDate ? serverDate : undefined,
        disabled: !validServerDate,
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
    if (!validServerDate || !serverDate) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.auth.login.error.title,
          "auth.login.error.title",
        ),
        text2: translateKey(
          en.edir.eventsupport.serverDateUnavailable,
          "edir.eventsupport.serverDateUnavailable",
        ),
      });
      return;
    }
    const parsedFields = assignmentFieldsSchema.safeParse(values);
    if (editAssignment && onUpdate) {
      if (!parsedFields.success) {
        Toast.show({
          type: "error",
          text1: translateKey(
            en.auth.login.error.title,
            "auth.login.error.title",
          ),
          text2:
            parsedFields.error.issues[0]?.message ??
            translateKey(en.edir.eventsupport.reviewTheAssignmentDetails),
        });
        return;
      }
      if (Date.parse(parsedFields.data.scheduledDate) <= Date.now()) {
        Toast.show({
          type: "error",
          text1: translateKey(
            en.auth.login.error.title,
            "auth.login.error.title",
          ),
          text2: translateKey(
            en.edir.eventsupport.chooseAnActivityDateAndTimeThatIsNowOrLater,
          ),
        });
        return;
      }
      setSaving(true);
      try {
        await onUpdate({
          activityType: parsedFields.data.activityType,
          scheduledDate: parsedFields.data.scheduledDate,
          note: parsedFields.data.note,
          role: parsedFields.data.role,
        });
        closeBottomSheet();
      } catch (submitError) {
        Toast.show({
          type: "error",
          text1: translateKey(
            en.auth.login.error.title,
            "auth.login.error.title",
          ),
          text2: getErrorMessage(
            submitError,
            translateKey(en.edir.eventsupport.couldNotAssignTheActivity),
          ),
        });
      } finally {
        setSaving(false);
      }
      return;
    }
    const assignments = Object.values(selectedAssignments).map(
      ({ membershipId, role }) => ({ membershipId, role }),
    );
    if (!assignments.length) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.auth.login.error.title,
          "auth.login.error.title",
        ),
        text2: translateKey(en.edir.eventsupport.selectAtLeastOneMember),
      });
      return;
    }
    if (assignments.some((assignment) => !assignment.role)) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.auth.login.error.title,
          "auth.login.error.title",
        ),
        text2: translateKey(en.edir.eventsupport.selectARole),
      });
      return;
    }
    if (!parsedFields.success) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.auth.login.error.title,
          "auth.login.error.title",
        ),
        text2:
          parsedFields.error.issues[0]?.message ??
          translateKey(en.edir.eventsupport.reviewTheAssignmentDetails),
      });
      return;
    }
    const parsed = EdirValidation.BenefitAssistanceCreate.safeParse({
      activityType: parsedFields.data.activityType,
      scheduledDate: parsedFields.data.scheduledDate,
      note: parsedFields.data.note,
      assignments,
    });
    if (!parsed.success) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.auth.login.error.title,
          "auth.login.error.title",
        ),
        text2:
          parsed.error.issues[0]?.message ?? "Review the assignment details.",
      });
      return;
    }
    if (Date.parse(parsed.data.scheduledDate) <= Date.now()) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.auth.login.error.title,
          "auth.login.error.title",
        ),
        text2: translateKey(
          en.edir.eventsupport.chooseAnActivityDateAndTimeThatIsNowOrLater,
        ),
      });
      return;
    }

    openConfirmationModal({
      title: translateKey(en.edir.eventsupport.assignActivity),
      content: translateKey(en.edir.eventsupport.confirmAssignActivity),
      okButtonText: translateKey(en.edir.eventsupport.assignActivity),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: async () => {
        if (Date.parse(parsed.data.scheduledDate) <= Date.now()) {
          Toast.show({
            type: "error",
            text1: translateKey(
              en.auth.login.error.title,
              "auth.login.error.title",
            ),
            text2: translateKey(
              en.edir.eventsupport.chooseAnActivityDateAndTimeThatIsNowOrLater,
            ),
          });
          return;
        }
        setSaving(true);
        try {
          await onSubmit(parsed.data);
          closeBottomSheet();
        } catch (submitError) {
          Toast.show({
            type: "error",
            text1: translateKey(
              en.auth.login.error.title,
              "auth.login.error.title",
            ),
            text2: getErrorMessage(
              submitError,
              translateKey(en.edir.eventsupport.couldNotAssignTheActivity),
            ),
          });
        } finally {
          setSaving(false);
        }
      },
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const householdNotice = [
    i18n.t(
      translateKey(en.edir.eventsupport.selectAMemberToHelpTheHouseholdOf),
    ),
    event.subjectName ?? "",
    i18n.t(
      i18n.t(translateKey(en.edir.eventsupport.theAffectedHouseholdIsExcluded)),
    ),
  ].join(" ");

  const memberPicker = (
    <View className="gap-3">
      <Button
        title={translateKey(en.edir.eventsupport.selectAMember)}
        textColor={colors.primary}
        mode={buttonMode.OUTLINE}
        onPress={() => setShowMemberSelection(true)}
        disabled={memberSearchQuery.isFetching}
        className="mb-0"
      />
      <View className="gap-1">
        <Text
          disableTranslation
          style={{
            color: colors.onSurface,
            fontFamily: "PlusJakartaSansSemiBold",
          }}
        >
          {translateKey(en.edir.eventsupport.selectedMembers)}:{" "}
          {Object.keys(selectedAssignments).length}
        </Text>
        {Object.values(selectedAssignments).map((member) => (
          <View
            key={member.membershipId}
            className="flex-row items-center justify-between gap-2"
          >
            <Text
              disableTranslation
              className="flex-1"
              style={{ color: colors.onSurfaceVariant }}
            >
              #{member.memberNumber} · {member.memberName} ·{" "}
              {member.role
                ? translateKey(
                    member.role === "COORDINATOR"
                      ? en.edir.eventsupport.coordinator
                      : en.equb.member.member,
                  )
                : translateKey(en.edir.eventsupport.selectARole)}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`${translateKey(en.common.remove)} ${member.memberName}`}
              onPress={() =>
                setSelectedAssignments((current) => {
                  const next = { ...current };
                  delete next[member.membershipId];
                  return next;
                })
              }
            >
              <Text disableTranslation style={{ color: colors.primary }}>
                {translateKey(en.common.remove)}
              </Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <View className="flex-1 px-1 pb-4">
      <FormWrapper<AssignmentFormValues>
        headerTitle={translateKey(en.edir.eventsupport.assignObligation)}
        headerShown={false}
        defaultValues={{
          activityType: editAssignment
            ? (editAssignment.activityType as ActivityType)
            : "COOKING",
          scheduledDate: editAssignment?.scheduledDate
            ? editAssignment.scheduledDate
            : defaultScheduledDate(validServerDate ? serverDate : undefined),
          note: editAssignment?.note ?? "",
          role: editAssignment?.assignmentRole ?? "MEMBER",
        }}
        schema={assignmentFieldsSchema}
        fields={fields}
        topElement={
          <View className="gap-3">
            {!validServerDate ? (
              <Text
                disableTranslation
                style={{ color: colors.error }}
              >
                {translateKey(
                  en.edir.eventsupport.serverDateUnavailable,
                  "edir.eventsupport.serverDateUnavailable",
                )}
              </Text>
            ) : null}
            <Text
              disableTranslation
              className="rounded-xl p-3 text-sm"
              style={{
                backgroundColor: colors.surfaceVariant,
                color: colors.onSurfaceVariant,
              }}
            >
              {householdNotice}
            </Text>
            {editAssignment ? null : memberPicker}
          </View>
        }
        buttonTitle={
          editAssignment
            ? translateKey(en.common.save, "common.save")
            : translateKey(en.edir.eventsupport.assignActivity)
        }
        cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
        onCancel={onBack}
        submitButtonPosition="footer"
        loading={saving}
        disabled={
          saving ||
          !validServerDate ||
          (!editAssignment && !Object.keys(selectedAssignments).length)
        }
        onValuesChange={(values) => setActivityType(values.activityType)}
        onSubmit={(values) => void assignObligation(values)}
        onSuccess={() => {}}
        onError={() => {}}
      />
      {showMemberSelection ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: colors.surface, zIndex: 1, elevation: 1 },
          ]}
        >
          <PenaltyMemberSelectionScreen
            members={eligibleResults.map((member) => ({
              membershipId: member.membershipId,
              memberNumber: member.memberNumber,
              memberName: member.memberName,
            }))}
            selectedMembershipIds={Object.keys(selectedAssignments)}
            onConfirm={(membershipIds) => {
              setSelectedAssignments((current) => {
                const next: typeof current = {};
                membershipIds.forEach((membershipId, index) => {
                  const member =
                    eligibleResults.find(
                      (candidate) => candidate.membershipId === membershipId,
                    ) ??
                    memberResults.find(
                      (candidate) => candidate.membershipId === membershipId,
                    );
                  if (!member) return;
                  next[membershipId] = {
                    membershipId,
                    memberNumber: member.memberNumber,
                    memberName: member.memberName,
                    role: index === 0 ? "COORDINATOR" : "MEMBER",
                  };
                });
                return next;
              });
              setShowMemberSelection(false);
            }}
            onCancel={() => setShowMemberSelection(false)}
          />
        </View>
      ) : null}
    </View>
  );
}
