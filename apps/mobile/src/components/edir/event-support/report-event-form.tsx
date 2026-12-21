import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import {
  TextArea,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  useBottomSheetStore,
  type BottomSheetPropsType,
} from "@/src/store/bottom-sheet.store";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { PenaltyMemberSelectionScreen } from "@/src/components/edir/contributions/penalty-member-selection-screen";
import {
  cloneElement,
  isValidElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import {
  formatLabel,
  type EventMembership,
} from "./events-support-model";
import { DateField } from "../../equb/collection/collection-payment-form";
import { useBenefitMemberSearch } from "./events-support-data";
import { getErrorMessage } from "@/src/utils/error-message";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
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
};

function ReportMemberPickerField({
  label,
  placeholder,
  selectedLabel,
  onOpen,
  errorMessage,
}: {
  label: string;
  placeholder: string;
  selectedLabel: string;
  onOpen: () => void;
  errorMessage?: string;
}) {
  const { colors } = useTheme();

  return (
    <View className="gap-1">
      <Text disableTranslation style={{ color: colors.onSurface }}>
        {label}
      </Text>
      <Button
        title={selectedLabel || placeholder}
        onPress={onOpen}
        mode={buttonMode.OUTLINE}
        textColor={colors.primary}
        className="mb-0"
      />
      {errorMessage ? (
        <Text disableTranslation style={{ color: colors.error }}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

function ReportEventMemberSelectionScreen({
  memberships,
  selectedMembershipId,
  tenantId,
  workspaceId,
  onConfirm,
  onCancel,
}: {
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
}: ReportEventFormProps) {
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
    dateOfDeath: initialValues?.dateOfDeath ?? "",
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
      memberOptionRecords.find((member) => member.membershipId === nextMemberId);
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

  const openMemberSelection = () => {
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
      element: ReportMemberPickerField,
      props: {
        label: translateKey(en.audit.recordTypes.edirMember),
        placeholder: translateKey(en.edir.eventsupport.selectAnEdirMember),
        selectedLabel: selectedMember
          ? `${selectedMember.memberNumber} · ${selectedMember.memberName}`
          : "",
        onOpen: openMemberSelection,
      },
    },
    ...memberOptionRecords.map((member) => ({
      name: "subjectUserId" as const,
      element: StaticSelect,
      props: {
        label: translateKey(en.edir.eventsupport.personAffected2),
        placeholder: translateKey(en.edir.eventsupport.selectThePersonAffected),
        headerTitle: translateKey(en.edir.eventsupport.selectThePersonAffected),
        options: member.people
          .filter((person) => !person.reported)
          .map((person) => ({
            value: person.userId,
            label: `${person.name} · ${formatLabel(person.relationship)}`,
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
      element: DateField,
      props: {
        label: translateKey(en.edir.eventsupport.dateOfDeath),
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

    openConfirmationModal({
      title: translateKey(en.edir.eventsupport.recordEvent),
      content: translateKey(en.edir.eventsupport.confirmRecordMemberEvent),
      okButtonText: translateKey(en.edir.eventsupport.recordEvent),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: async () => {
        setSaving(true);
        try {
          await onSubmit(parsed.data);
          closeBottomSheet();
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
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  return (
    <View className="flex-1 px-1 pb-4">
      <FormWrapper<ReportEventValues>
        headerTitle={translateKey(en.workspace.recordMemberEvent)}
        headerShown={false}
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
        buttonTitle={translateKey(en.edir.eventsupport.recordEvent)}
        cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
        onCancel={closeBottomSheet}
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
  );
}
