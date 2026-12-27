import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { TextArea, textInputMode } from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import i18n from "@/i18n";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { Index as AppHeader } from "@/src/components/common/header";
import { ChevronDown, Info, UserPlus, X } from "lucide-react-native";
import { scale } from "react-native-size-matters";
import { Pill } from "@/src/components/ui/design-kit";
import {
  FieldLabel,
  PaymentMethodSegment,
} from "../../equb/collection/collection-payment-form";
import { activityIcons, initials } from "./report-detail-sections";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Checkbox, useTheme } from "react-native-paper";
import { z } from "zod";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { DateTimeField } from "../date-time-field";
import { useBenefitMemberSearch } from "./events-support-data";
import { openMemberSelectionSheet } from "@/src/components/edir/contributions/penalty-member-selection-screen";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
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

export function AssignObligationHeader(_props: { event: DeathEvent }) {
  const { colors } = useTheme();
  return (
    <View className="flex-row items-center gap-2 px-1">
      <Text
        disableTranslation
        numberOfLines={1}
        style={{
          flex: 1,
          fontSize: scale(14),
          color: colors.onSurface,
          fontFamily: "PlusJakartaSansBold",
        }}
      >
        {translateKey(en.edir.eventsupport.assignObligation)}
      </Text>
    </View>
  );
}

/** Activity picker: a 3-column grid of icon tiles. */
function ActivityGrid({
  label,
  options,
  value,
  onChangeText,
  errorMessage,
  disabled,
}: {
  label: string;
  options: { value: ActivityType; label: string }[];
  value?: string;
  onChangeText?: (value: string) => void;
  errorMessage?: string;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View>
      <FieldLabel>{label}</FieldLabel>
      <View accessibilityRole="radiogroup" style={assignStyles.grid}>
        {options.map((option) => {
          const selected = option.value === value;
          const Icon = activityIcons[option.value];
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled }}
              disabled={disabled}
              onPress={() => onChangeText?.(option.value)}
              style={[
                assignStyles.gridItem,
                {
                  backgroundColor: selected
                    ? colors.primaryContainer
                    : colors.surface,
                  borderColor: selected
                    ? colors.primary
                    : colors.outlineVariant,
                },
              ]}
            >
              <Icon
                size={18}
                color={selected ? colors.primary : colors.onSurfaceVariant}
              />
              <Text
                disableTranslation
                numberOfLines={1}
                style={[
                  assignStyles.gridLabel,
                  {
                    color: selected ? colors.primary : colors.onSurface,
                    fontFamily: selected
                      ? "PlusJakartaSansBold"
                      : "PlusJakartaSansMedium",
                  },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {errorMessage ? (
        <Text style={{ color: colors.error, fontSize: scale(11) }}>
          {errorMessage}
        </Text>
      ) : null}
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
  const { colors, dark } = useTheme();
  const avatarBg = dark ? "#2B6CB0" : "#5691E8";
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [saving, setSaving] = useState(false);
  const validServerDate = z.iso.date().safeParse(serverDate).success;
  const [membersExpanded, setMembersExpanded] = useState(true);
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
                assignment.status !== "CANCELLED" &&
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
          assignment.status !== "CANCELLED" &&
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
      element: ActivityGrid,
      props: {
        label: translateKey(
          en.edir.eventsupport.activity,
          "edir.eventsupport.activity",
        ),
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
            element: PaymentMethodSegment,
            props: {
              label: translateKey(en.common.role),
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
      className: "mt-4",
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
        onBack();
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
          onBack();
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

  const confirmRemoveMember = (member: {
    membershipId: string;
    memberName: string;
  }) => {
    openConfirmationModal({
      title: translateKey(en.common.remove),
      content: i18n.t(
        translateKey(en.edir.eventsupport.detail.confirmRemoveSelectedMember),
        { name: member.memberName },
      ),
      okButtonText: translateKey(en.common.remove),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: async () => {
        setSelectedAssignments((current) => {
          const next = { ...current };
          delete next[member.membershipId];
          return next;
        });
      },
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openMemberPicker = () =>
    openMemberSelectionSheet({
      members: eligibleResults.map((member) => ({
        membershipId: member.membershipId,
        memberNumber: member.memberNumber,
        memberName: member.memberName,
      })),
      selectedMembershipIds: Object.keys(selectedAssignments),
      onConfirm: (membershipIds) => {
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
        closeBottomSheet();
      },
      onCancel: closeBottomSheet,
    });

  const selectedList = Object.values(selectedAssignments);
  const memberPicker = (
    <View style={assignStyles.picker}>
      {selectedList.length ? (
        <View
          style={[
            assignStyles.selectedCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: membersExpanded }}
            onPress={() => setMembersExpanded((value) => !value)}
            style={assignStyles.pickerHeader}
          >
            <Text
              disableTranslation
              style={[assignStyles.pickerTitle, { color: colors.onSurface }]}
            >
              {translateKey(en.edir.eventsupport.selectedMembers)}
            </Text>
            <View
              style={[
                assignStyles.countBadge,
                { backgroundColor: colors.primary },
              ]}
            >
              <Text
                disableTranslation
                style={[assignStyles.countText, { color: colors.onPrimary }]}
              >
                {selectedList.length}
              </Text>
            </View>
            <View style={assignStyles.spacer} />
            <View
              style={[
                assignStyles.chevron,
                { backgroundColor: colors.surfaceVariant },
              ]}
            >
              <ChevronDown
                size={16}
                color={colors.onSurfaceVariant}
                style={{
                  transform: [{ rotate: membersExpanded ? "180deg" : "0deg" }],
                }}
              />
            </View>
          </Pressable>
          {membersExpanded &&
            selectedList.map((member) => (
              <View
                key={member.membershipId}
                style={[
                  assignStyles.selectedRow,
                  {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.outlineVariant,
                  },
                ]}
              >
                <View
                  style={[assignStyles.avatar, { backgroundColor: avatarBg }]}
                >
                  <Text
                    disableTranslation
                    style={[assignStyles.avatarText, { color: "#FFFFFF" }]}
                  >
                    {initials(member.memberName)}
                  </Text>
                </View>
                <View style={assignStyles.selectedCopy}>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[
                      assignStyles.selectedName,
                      { color: colors.onSurface },
                    ]}
                  >
                    {member.memberName}
                  </Text>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[
                      assignStyles.selectedSub,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {`#${member.memberNumber}`}
                  </Text>
                </View>
                <View>
                  <Pill
                    label={
                      member.role
                        ? translateKey(
                            member.role === "COORDINATOR"
                              ? en.edir.eventsupport.coordinator
                              : en.equb.member.member,
                          )
                        : translateKey(en.edir.eventsupport.selectARole)
                    }
                    tone={member.role === "COORDINATOR" ? "primary" : "neutral"}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${translateKey(en.common.remove)} ${member.memberName}`}
                  hitSlop={8}
                  onPress={() => confirmRemoveMember(member)}
                  style={[
                    assignStyles.remove,
                    { backgroundColor: colors.surfaceVariant },
                  ]}
                >
                  <X size={13} color={colors.onSurfaceVariant} />
                </Pressable>
              </View>
            ))}
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={openMemberPicker}
        disabled={memberSearchQuery.isFetching}
        style={[
          assignStyles.selectButton,
          { borderColor: colors.primary, backgroundColor: colors.surface },
        ]}
      >
        <UserPlus size={16} color={colors.primary} />
        <Text
          disableTranslation
          style={[assignStyles.selectButtonText, { color: colors.primary }]}
        >
          {translateKey(en.edir.eventsupport.selectAMember)}
        </Text>
      </Pressable>
      <View style={assignStyles.hintRow}>
        <Info size={13} color={colors.onSurfaceVariant} />
        <Text
          disableTranslation
          style={[assignStyles.hint, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(en.edir.eventsupport.detail.householdExcluded)}
        </Text>
      </View>
    </View>
  );

  return (
    <View style={assignStyles.screen}>
      <View style={assignStyles.screen}>
        <AppHeader
          title={
            editAssignment
              ? translateKey(en.common.edit)
              : translateKey(en.edir.eventsupport.assignObligation)
          }
          onBackPress={onBack}
          animateBackIcon={false}
        />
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
            <View style={assignStyles.top}>
              {!validServerDate ? (
                <Text
                  disableTranslation
                  style={[assignStyles.hint, { color: colors.error }]}
                >
                  {translateKey(
                    en.edir.eventsupport.serverDateUnavailable,
                    "edir.eventsupport.serverDateUnavailable",
                  )}
                </Text>
              ) : null}
            </View>
          }
          bottomElement={editAssignment ? undefined : memberPicker}
          buttonTitle={
            editAssignment
              ? translateKey(en.common.save, "common.save")
              : translateKey(en.edir.eventsupport.assignActivity)
          }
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
      </View>
    </View>
  );
}

const assignStyles = StyleSheet.create({
  screen: { flex: 1 },
  top: { gap: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gridItem: {
    width: "31.5%",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 64,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 4,
  },
  gridLabel: { fontSize: scale(11) },
  picker: { gap: 8 },
  pickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
  },
  pickerTitle: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  selectedCard: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12 },
  selectedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: scale(10), fontFamily: "PlusJakartaSansBold" },
  selectedCopy: { flex: 1, minWidth: 0 },
  selectedName: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  selectedSub: { fontSize: scale(10.5) },
  spacer: { flex: 1 },
  countBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: { fontSize: scale(10), fontFamily: "PlusJakartaSansBold" },
  chevron: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  remove: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  selectButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 12,
  },
  selectButtonText: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  hintRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  hint: { flex: 1, fontSize: scale(10.5) },
});
