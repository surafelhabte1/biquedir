import {
  FormWrapper,
  type FieldConfig,
  type FormWrapperRef,
} from "@/src/components/forms/form-wrapper";
import { Index as AppHeader } from "@/src/components/common/header";
import { TextArea, textInputMode } from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  useBottomSheetStore,
  type BottomSheetPropsType,
} from "@/src/store/bottom-sheet.store";
import {
  defaultModalProps,
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { PenaltyMemberSelectionScreen } from "@/src/components/edir/contributions/penalty-member-selection-screen";
import React, {
  cloneElement,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Dimensions, Pressable, StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import { ChevronDown } from "lucide-react-native";
import { Banner, toneColors } from "@/src/components/ui/design-kit";
import { useTheme } from "react-native-paper";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { formatLabel, type EventMembership } from "./events-support-model";
import {
  DateField,
  FieldError,
  FieldLabel,
} from "../../equb/collection/collection-payment-form";
import { useBenefitMemberSearch } from "./events-support-data";
import { formatWeekdayDate } from "../contributions/types";
import { getErrorMessage } from "@/src/utils/error-message";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { z } from "zod";

const ReportEventSchema = EdirValidation.BenefitDeathEventCreate.extend({
  dateOfDeath: z.iso.date(),
});

type ReportEventValues = {
  membershipId: string;
  subjectUserId: string;
  dateOfDeath: string;
  description: string;
};

type ReportEventFormProps = {
  memberships: EventMembership[];
  tenantId: string;
  workspaceId?: string;
  onSubmit: (input: {
    membershipId: string;
    subjectUserId: string;
    dateOfDeath: string;
    description?: string;
  }) => Promise<void>;
  serverDate?: string;
  initialValues?: ReportEventValues;
  initialSelectedMemberId?: string;
  /** Screen mode (own route): shows a header with this back action and picks the member inline. */
  onBack?: () => void;
  /** Screen header title; defaults to "Record member event". */
  title?: string;
  /** Footer button label; defaults to "Record event". */
  submitLabel?: string;
  /** Info banner above the fields. */
  notice?: string;
  /** Members report for their own household: no member picker when there is only one. */
  hideMemberPicker?: boolean;
};

/** Keeps membershipId in the form without showing a picker. */
function HiddenField() {
  return null;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toLocaleUpperCase())
    .join("");

function ReportMemberPickerField({
  label,
  placeholder,
  selectedName,
  selectedNumber,
  onOpen,
  errorMessage,
}: {
  label: string;
  placeholder: string;
  selectedName?: string;
  selectedNumber?: string;
  onOpen: () => void;
  errorMessage?: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const avatar = toneColors(theme, "primary");

  return (
    <View style={formStyles.field}>
      <FieldLabel>{label}</FieldLabel>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onOpen}
        style={[
          formStyles.picker,
          {
            backgroundColor: colors.surface,
            borderColor: errorMessage ? colors.error : colors.outlineVariant,
          },
        ]}
      >
        {selectedName ? (
          <View style={[formStyles.avatar, { backgroundColor: avatar.bg }]}>
            <Text
              disableTranslation
              style={[formStyles.avatarText, { color: avatar.fg }]}
            >
              {initials(selectedName)}
            </Text>
          </View>
        ) : null}
        <Text
          disableTranslation
          numberOfLines={1}
          style={[
            formStyles.pickerText,
            {
              color: selectedName ? colors.onSurface : colors.onSurfaceVariant,
              fontFamily: selectedName
                ? "PlusJakartaSansSemiBold"
                : "PlusJakartaSans",
            },
          ]}
        >
          {selectedName
            ? `${selectedName} · #${selectedNumber ?? ""}`
            : placeholder}
        </Text>
        <ChevronDown size={18} color={colors.onSurfaceVariant} />
      </Pressable>
      <FieldError message={errorMessage} />
    </View>
  );
}

/** The household's people as a radio list (same value as the old select). */
function PersonRadioList({
  label,
  options,
  value,
  onChangeText,
  errorMessage,
  disabled,
  hint,
}: {
  label: string;
  options: { value: string; name: string; relationship: string }[];
  value?: string;
  onChangeText?: (value: string) => void;
  errorMessage?: string;
  disabled?: boolean;
  hint?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={formStyles.field}>
      <FieldLabel>{label}</FieldLabel>
      {options.length ? (
        <View
          accessibilityRole="radiogroup"
          style={[
            formStyles.radioCard,
            {
              backgroundColor: colors.surface,
              borderColor: errorMessage ? colors.error : colors.outlineVariant,
            },
          ]}
        >
          {options.map((option, index) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected, disabled }}
                accessibilityLabel={`${option.name}, ${option.relationship}`}
                disabled={disabled}
                onPress={() => onChangeText?.(option.value)}
                style={[
                  formStyles.radioRow,
                  index > 0
                    ? {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: colors.outlineVariant,
                      }
                    : undefined,
                ]}
              >
                <View
                  style={[
                    formStyles.radio,
                    {
                      borderColor: selected ? colors.primary : colors.outline,
                    },
                  ]}
                >
                  {selected ? (
                    <View
                      style={[
                        formStyles.radioDot,
                        { backgroundColor: colors.primary },
                      ]}
                    />
                  ) : null}
                </View>
                <View style={formStyles.radioCopy}>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[formStyles.radioName, { color: colors.onSurface }]}
                  >
                    {option.name}
                  </Text>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[
                      formStyles.radioSub,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {option.relationship}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {hint ? (
        <Text
          disableTranslation
          style={[formStyles.hint, { color: colors.onSurfaceVariant }]}
        >
          {hint}
        </Text>
      ) : null}
      <FieldError message={errorMessage} />
    </View>
  );
}

/** Date of death with a standing hint underneath. */
function DateOfDeathField(
  props: React.ComponentProps<typeof DateField> & { hint?: string },
) {
  const { colors } = useTheme();
  const { hint, ...rest } = props;
  return (
    <View style={formStyles.field}>
      <DateField {...rest} />
      {rest.value && !rest.errorMessage ? (
        <Text
          disableTranslation
          style={[formStyles.ethiopian, { color: colors.primary }]}
        >
          = {formatWeekdayDate(rest.value)}
        </Text>
      ) : null}
      {hint && !rest.errorMessage ? (
        <Text
          disableTranslation
          style={[formStyles.hint, { color: colors.onSurfaceVariant }]}
        >
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const formStyles = StyleSheet.create({
  picker: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 54,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  pickerText: { flex: 1, minWidth: 0, fontSize: scale(13.5) },
  radioCard: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 16 },
  radioRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 13,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  radioCopy: { flex: 1, minWidth: 0, gap: 2 },
  radioName: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  radioSub: { fontSize: scale(11.5) },
  hint: { fontSize: scale(11.5), marginTop: 6 },
  ethiopian: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
    marginTop: 6,
  },
  field: { marginBottom: 18 },
  screen: { flex: 1 },
  notice: { marginTop: 12, marginBottom: 16 },
});

function ReportEventMemberSelectionScreen({
  embedded = false,
  memberships,
  selectedMembershipId,
  tenantId,
  workspaceId,
  onConfirm,
  onCancel,
}: {
  /** Inside an auto-height sheet: content-sized, list capped and scrollable. */
  embedded?: boolean;
  memberships: EventMembership[];
  selectedMembershipId: string;
  tenantId: string;
  workspaceId?: string;
  onConfirm: (member: EventMembership) => void;
  onCancel: () => void;
}) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const memberSearchQuery = useBenefitMemberSearch(
    tenantId,
    workspaceId ?? "",
    debouncedSearch,
    page,
    Boolean(workspaceId),
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const pageMembers = workspaceId
    ? (memberSearchQuery.data?.memberships ?? [])
    : memberships;
  const selectedMember = memberships.find(
    (member) => member.membershipId === selectedMembershipId,
  );
  const selectionMembers =
    workspaceId &&
    selectedMember &&
    !pageMembers.some(
      (member) => member.membershipId === selectedMember.membershipId,
    )
      ? [...pageMembers, selectedMember]
      : pageMembers;

  return (
    <PenaltyMemberSelectionScreen
      embedded={embedded}
      listMaxHeight={
        embedded ? Dimensions.get("window").height * 0.5 : undefined
      }
      members={selectionMembers.map((member) => ({
        membershipId: member.membershipId,
        memberNumber: member.memberNumber,
        memberName: member.memberName,
        caption: member.currentHeadName ?? member.workspaceName,
      }))}
      selectedMembershipIds={selectedMembershipId ? [selectedMembershipId] : []}
      singleSelect
      listOptions={
        workspaceId
          ? {
              page,
              pageSize: 5,
              totalCount:
                memberSearchQuery.data?.total ?? selectionMembers.length,
              clientSidePagination: false,
              loading: memberSearchQuery.isFetching,
              error: memberSearchQuery.error
                ? getErrorMessage(
                    memberSearchQuery.error,
                    translateKey(en.common.somethingWentWrong),
                  )
                : undefined,
              onRetry: () => void memberSearchQuery.refetch(),
              onPageChange: setPage,
              onSearch: setSearch,
            }
          : undefined
      }
      onConfirm={(membershipIds) => {
        const selected = selectionMembers.find(
          (member) => member.membershipId === membershipIds[0],
        );
        if (selected) onConfirm(selected);
      }}
      onCancel={onCancel}
    />
  );
}

export function ReportEventForm({
  memberships,
  tenantId,
  workspaceId,
  onSubmit,
  serverDate,
  initialValues,
  initialSelectedMemberId,
  onBack,
  title,
  submitLabel,
  notice,
  hideMemberPicker = false,
}: ReportEventFormProps) {
  const screenMode = Boolean(onBack);
  const formRef = useRef<FormWrapperRef<ReportEventValues>>(null);
  const [pickedMemberId, setPickedMemberId] = useState<string>();
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const validServerDate = z.iso.date().safeParse(serverDate).success;
  const reportFormSheetRef = useRef<BottomSheetPropsType | null>(null);
  const [knownMemberships, setKnownMemberships] = useState(memberships);
  const selectedMemberId =
    pickedMemberId ??
    initialSelectedMemberId ??
    initialValues?.membershipId ??
    memberships[0]?.membershipId ??
    "";
  const initialMember = memberships.find(
    (member) => member.membershipId === selectedMemberId,
  );
  const formValuesRef = useRef<ReportEventValues>({
    membershipId: initialValues?.membershipId ?? selectedMemberId,
    subjectUserId:
      initialValues?.subjectUserId ??
      initialMember?.people.find((person) => !person.reported)?.userId ??
      "",
    dateOfDeath:
      initialValues?.dateOfDeath ??
      (validServerDate && serverDate ? serverDate : ""),
    description: initialValues?.description ?? "",
  });

  useEffect(() => {
    setKnownMemberships((current) => [
      ...current.filter(
        (member) =>
          !memberships.some(
            (result) => result.membershipId === member.membershipId,
          ),
      ),
      ...memberships,
    ]);
  }, [memberships]);

  const memberOptionRecords = useMemo(
    () => [
      ...knownMemberships.filter(
        (member) =>
          !memberships.some(
            (option) => option.membershipId === member.membershipId,
          ),
      ),
      ...memberships,
    ],
    [knownMemberships, memberships],
  );
  const selectedMember = memberOptionRecords.find(
    (member) => member.membershipId === selectedMemberId,
  );

  const restoreReportForm = (selectedMember?: EventMembership) => {
    const previousSheet = reportFormSheetRef.current;
    if (!previousSheet) return;

    const formElement = previousSheet.children;
    if (!isValidElement<ReportEventFormProps>(formElement)) {
      useBottomSheetStore.getState().openBottomSheet(previousSheet);
      reportFormSheetRef.current = null;
      return;
    }

    const nextMemberId = selectedMember?.membershipId ?? selectedMemberId;
    const resolvedSelectedMember =
      selectedMember ??
      memberOptionRecords.find(
        (member) => member.membershipId === nextMemberId,
      );
    const membershipsForForm = resolvedSelectedMember
      ? [
          ...formElement.props.memberships.filter(
            (member) => member.membershipId !== nextMemberId,
          ),
          resolvedSelectedMember,
        ]
      : formElement.props.memberships;
    const nextValues: ReportEventValues = {
      ...formValuesRef.current,
      membershipId: nextMemberId,
      subjectUserId:
        nextMemberId === selectedMemberId
          ? formValuesRef.current.subjectUserId
          : "",
    };

    useBottomSheetStore.getState().openBottomSheet({
      ...previousSheet,
      children: cloneElement(formElement, {
        memberships: membershipsForForm,
        initialSelectedMemberId: nextMemberId,
        initialValues: nextValues,
      }),
    });
    reportFormSheetRef.current = null;
  };

  // Screen mode: the picker opens in a sheet over the form; the form keeps its values.
  const pickMemberInline = (member: EventMembership) => {
    setKnownMemberships((current) => [
      ...current.filter((item) => item.membershipId !== member.membershipId),
      member,
    ]);
    if (member.membershipId !== selectedMemberId) {
      setPickedMemberId(member.membershipId);
      formRef.current?.setValue("membershipId", member.membershipId);
      formRef.current?.setValue(
        "subjectUserId",
        member.people.find((person) => !person.reported)?.userId ?? "",
      );
    }
    closeBottomSheet();
  };

  const openMemberSelection = () => {
    if (screenMode) {
      useBottomSheetStore.getState().openBottomSheet({
        title: translateKey(en.edir.eventsupport.selectAnEdirMember),
        // Fit the sheet to its content; only the list scrolls.
        snapPoints: "auto",
        fitToContents: true,
        scrollableContent: false,
        children: (
          <ReportEventMemberSelectionScreen
            embedded
            memberships={memberOptionRecords}
            selectedMembershipId={selectedMemberId}
            tenantId={tenantId}
            workspaceId={workspaceId}
            onConfirm={pickMemberInline}
            onCancel={closeBottomSheet}
          />
        ),
        containerStyle: {
          header: { paddingHorizontal: 10 },
          body: { paddingHorizontal: 10 },
        },
      });
      return;
    }
    reportFormSheetRef.current =
      useBottomSheetStore.getState().bottomSheetProps;

    useBottomSheetStore.getState().openBottomSheet({
      title: translateKey(en.edir.eventsupport.selectAnEdirMember),
      snapPoints: ["85%"],
      scrollableContent: false,
      children: (
        <ReportEventMemberSelectionScreen
          memberships={memberOptionRecords}
          selectedMembershipId={selectedMemberId}
          tenantId={tenantId}
          workspaceId={workspaceId}
          onConfirm={restoreReportForm}
          onCancel={() => restoreReportForm()}
        />
      ),
      onClose: () => setTimeout(() => restoreReportForm(), 0),
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
    });
  };

  const fields: FieldConfig<ReportEventValues>[] = [
    {
      name: "membershipId",
      element:
        hideMemberPicker && memberOptionRecords.length <= 1
          ? HiddenField
          : ReportMemberPickerField,
      props: {
        label: translateKey(en.audit.recordTypes.edirMember),
        placeholder: translateKey(en.edir.eventsupport.selectAnEdirMember),
        selectedName: selectedMember?.memberName,
        selectedNumber: selectedMember?.memberNumber,
        onOpen: openMemberSelection,
      },
    },
    ...memberOptionRecords.map((member) => ({
      name: "subjectUserId" as const,
      element: PersonRadioList,
      props: {
        label: translateKey(en.edir.eventsupport.personAffected2),
        options: member.people
          .filter((person) => !person.reported)
          .map((person) => ({
            value: person.userId,
            name: person.name,
            relationship: formatLabel(person.relationship),
          })),
        disabled: !member.people.some((person) => !person.reported),
        hint: member.people.some((person) => !person.reported)
          ? undefined
          : translateKey(
              "edir.eventsupport.allPeopleInThisHouseholdWereAlreadyReported",
            ),
      },
      dependsOn: "membershipId" as const,
      showIf: (membershipId: unknown) => membershipId === member.membershipId,
    })),
    {
      name: "dateOfDeath",
      element: DateOfDeathField,
      props: {
        label: translateKey(en.edir.eventsupport.dateOfDeath),
        hint: translateKey(en.edir.eventsupport.deathDateCannotBeInTheFuture),
        placeholder: "YYYY-MM-DD",
        mode: textInputMode.OUTLINE,
        accessibilityLabel: translateKey(en.edir.eventsupport.dateOfDeath),
        maxDate: validServerDate ? serverDate : undefined,
        disabled: !validServerDate,
      },
    },
    {
      name: "description",
      element: TextArea,
      props: {
        label: translateKey(en.edir.eventsupport.descriptionOptional),
        placeholder: translateKey(en.edir.eventsupport.descriptionPlaceholder),
        mode: textInputMode.OUTLINE,
        numberOfLines: 4,
        maxLength: 2000,
      },
    },
  ];

  const reportEvent = async (values: ReportEventValues) => {
    setError("");
    if (!validServerDate || !serverDate) {
      setError(
        translateKey(
          en.edir.eventsupport.serverDateUnavailable,
          "edir.eventsupport.serverDateUnavailable",
        ),
      );
      return;
    }
    if (values.dateOfDeath > serverDate) {
      setError(
        translateKey(
          en.edir.eventsupport.deathDateCannotBeInTheFuture,
          "edir.eventsupport.deathDateCannotBeInTheFuture",
        ),
      );
      return;
    }
    const parsed = ReportEventSchema.safeParse(values);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Review the event details.");
      return;
    }

    const person = memberOptionRecords
      .find((member) => member.membershipId === parsed.data.membershipId)
      ?.people.find((item) => item.userId === parsed.data.subjectUserId);
    openConfirmationModal({
      title: submitLabel
        ? i18n.t(translateKey(en.edir.eventsupport.confirmReportTitle))
        : translateKey(en.edir.eventsupport.recordEvent),
      content:
        submitLabel && person
          ? i18n.t(translateKey(en.edir.eventsupport.confirmReportMessage), {
              name: person.name,
              relationship: formatLabel(person.relationship),
              date: formatWeekdayDate(parsed.data.dateOfDeath),
            })
          : translateKey(en.edir.eventsupport.confirmRecordMemberEvent),
      okButtonText:
        submitLabel ?? translateKey(en.edir.eventsupport.recordEvent),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: async () => {
        setSaving(true);
        try {
          await onSubmit(parsed.data);
          if (onBack) onBack();
          else closeBottomSheet();
        } catch (submitError) {
          setError(
            getErrorMessage(
              submitError,
              translateKey(en.edir.eventsupport.couldNotRecordTheMemberEvent),
            ),
          );
        } finally {
          setSaving(false);
        }
      },
      onCancel: () => {},
    });
    openModal({
      ...defaultModalProps,
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  return (
    <View style={formStyles.screen}>
      {screenMode ? (
        <View>
          <AppHeader
            title={title ?? translateKey(en.workspace.recordMemberEvent)}
            onBackPress={onBack}
            animateBackIcon={false}
          />
        </View>
      ) : null}
      <View style={formStyles.screen}>
        <FormWrapper<ReportEventValues>
          ref={formRef}
          headerTitle={translateKey(en.workspace.recordMemberEvent)}
          headerShown={false}
          topElement={
            notice ? (
              <Banner message={notice} style={formStyles.notice} />
            ) : undefined
          }
          defaultValues={formValuesRef.current}
          schema={ReportEventSchema}
          fields={fields}
          bottomElement={
            error || !validServerDate ? (
              <Text disableTranslation style={{ color: colors.error }}>
                {error ||
                  translateKey(
                    en.edir.eventsupport.serverDateUnavailable,
                    "edir.eventsupport.serverDateUnavailable",
                  )}
              </Text>
            ) : undefined
          }
          buttonTitle={
            submitLabel ?? translateKey(en.edir.eventsupport.recordEvent)
          }
          submitButtonPosition="footer"
          loading={saving}
          disabled={
            saving ||
            !validServerDate ||
            !memberOptionRecords.length ||
            !memberOptionRecords.some((member) =>
              member.people.some((person) => !person.reported),
            )
          }
          onSubmit={(values) => void reportEvent(values)}
          onValuesChange={(values) => {
            formValuesRef.current = values;
          }}
          onSuccess={() => {}}
          onError={() => {}}
        />
      </View>
    </View>
  );
}
