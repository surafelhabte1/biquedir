import { Index as Header } from "@/src/components/common/header";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import Button, { buttonMode } from "@/src/components/ui/button";
import {
  textInputMode,
  TextInput,
  PhoneNumberInput,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { loadEdirData } from "@/src/components/edir/data";
import type { EdirData } from "@/src/components/edir/types";
import type { Membership } from "../../../../packages/contracts/src/edir";
import type {
  PersonCandidate,
  PersonIdentity,
  PersonLookupResult,
} from "../../../../packages/contracts/src/platform/person";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  ArrowLeft,
  CalendarDays,
  RefreshCcw,
  Search,
  StepBack,
  UserRoundPlus,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { DatePickerModal } from "react-native-paper-dates";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import Toast from "@/src/utils/toast";

type Step = "search" | "create" | "register";
type PersonFormValues = {
  givenName: string;
  fatherName: string;
  grandfatherName: string;
  phone: string;
  email: string;
};
type RegistrationValues = { joinDate: string };

const personSchema = z.object({
  givenName: z.string().trim().min(1, "Given name is required.").max(200),
  fatherName: z.string().trim().optional(),
  grandfatherName: z.string().trim().optional(),
  phone: z
    .union([
      z.literal(""),
      z.string().regex(/^[79]\d{8}$/, "Enter a valid Ethiopian phone number."),
    ])
    .optional(),
  email: z.union([z.literal(""), z.email()]).optional(),
});

const personFields: FieldConfig<PersonFormValues>[] = [
  {
    name: "givenName",
    element: TextInput,
    props: { label: "Given name", mode: textInputMode.OUTLINE, maxLength: 200 },
  },
  {
    name: "fatherName",
    element: TextInput,
    props: {
      label: "Father name",
      mode: textInputMode.OUTLINE,
      maxLength: 200,
    },
  },
  {
    name: "grandfatherName",
    element: TextInput,
    props: {
      label: "Grandfather name",
      mode: textInputMode.OUTLINE,
      maxLength: 200,
    },
  },
  {
    name: "phone",
    element: PhoneNumberInput,
    props: {
      label: "Phone (optional)",
      mode: textInputMode.OUTLINE,
      maxLength: 9,
      keyboardType: "phone-pad",
    },
  },
  {
    name: "email",
    element: TextInput,
    props: {
      label: "Email (optional)",
      mode: textInputMode.OUTLINE,
      maxLength: 254,
      keyboardType: "email-address",
    },
  },
];

const personDefaults: PersonFormValues = {
  givenName: "",
  fatherName: "",
  grandfatherName: "",
  phone: "",
  email: "",
};

function personName(person: PersonCandidate) {
  return (
    person.displayName ||
    [person.givenName, person.fatherName, person.grandfatherName]
      .filter(Boolean)
      .join(" ")
  );
}

function errorText(error: unknown) {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { message?: unknown } } })
      .response;
    if (typeof response?.data?.message === "string") {
      return response.data.message;
    }
  }
  return error instanceof Error ? error.message : "Please try again.";
}

function dateFromIso(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
}

function isoFromDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function JoiningDatePicker({
  value,
  onChangeText,
  error,
  errorMessage,
  earliestDate,
  latestDate,
}: {
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  earliestDate?: string;
  latestDate: string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const dateValue = value ? dateFromIso(value) : undefined;

  return (
    <View style={styles.datePickerField}>
      <Text
        disableTranslation
        style={[styles.datePickerLabel, { color: colors.onSurface }]}
      >
        Joining date
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Choose joining date"
        onPress={() => setOpen(true)}
        style={[
          styles.datePickerButton,
          {
            backgroundColor: colors.surface,
            borderColor: error ? colors.error : colors.outline,
          },
        ]}
      >
        <Text
          disableTranslation
          style={[
            styles.datePickerValue,
            {
              color: dateValue ? colors.onSurface : colors.onSurfaceVariant,
            },
          ]}
        >
          {value || "Select joining date"}
        </Text>
        <CalendarDays size={18} color={colors.primary} />
      </Pressable>
      {error && errorMessage && (
        <Text
          disableTranslation
          style={[styles.datePickerError, { color: colors.error }]}
        >
          {errorMessage}
        </Text>
      )}
      <DatePickerModal
        locale="en"
        mode="single"
        visible={open}
        onDismiss={() => setOpen(false)}
        date={dateValue}
        onConfirm={({ date: selectedDate }) => {
          setOpen(false);
          if (selectedDate) onChangeText?.(isoFromDate(selectedDate));
        }}
        validRange={{
          startDate: earliestDate ? dateFromIso(earliestDate) : undefined,
          endDate: dateFromIso(latestDate),
        }}
        allowEditing={false}
      />
    </View>
  );
}

function StepProgress({ activeStep }: { activeStep: number }) {
  const { colors } = useTheme();
  const steps = ["Find person", "Details", "Register"];

  return (
    <View style={styles.stepProgress}>
      {steps.map((label, index) => {
        const step = index + 1;
        const isActive = step === activeStep;
        const isComplete = step < activeStep;

        return (
          <View key={label} style={styles.stepItem}>
            <View
              style={[
                styles.stepNumber,
                {
                  backgroundColor:
                    isActive || isComplete
                      ? colors.primary
                      : colors.surfaceVariant,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  styles.stepNumberText,
                  {
                    color:
                      isActive || isComplete
                        ? colors.onPrimary
                        : colors.onSurfaceVariant,
                  },
                ]}
              >
                {step}
              </Text>
            </View>
            <Text
              disableTranslation
              style={[
                styles.stepLabel,
                {
                  color: isActive ? colors.primary : colors.onSurfaceVariant,
                  fontFamily: isActive
                    ? "PlusJakartaSansSemiBold"
                    : "PlusJakartaSans",
                },
              ]}
            >
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function SearchResults({
  result,
  canCreate,
  onSelect,
  onCreate,
}: {
  result: PersonLookupResult;
  canCreate: boolean;
  onSelect: (person: PersonCandidate) => void;
  onCreate: () => void;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );

  return (
    <View style={styles.resultsContent}>
      {result.candidates.length === 0 ? (
        <View
          style={[
            styles.messageCard,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.sectionTitle, { color: colors.onSurface }]}
          >
            No matches found
          </Text>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            No person is recorded with this phone number.
          </Text>
        </View>
      ) : (
        result.candidates.map((candidate) => (
          <View
            key={candidate.personId}
            style={[
              styles.candidate,
              {
                borderColor: colors.outline,
                backgroundColor: colors.surface,
                display: "flex",
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.candidateName, { color: colors.onSurface }]}
            >
              {personName(candidate)}
            </Text>
            <Button
              title="Select"
              onPress={() => {
                closeBottomSheet();
                onSelect(candidate);
              }}
              mode={buttonMode.OUTLINE}
              tranparent
              style={{ ...styles.selectButton, borderColor: colors.outline }}
              contentStyle={styles.selectContent}
              textColor={colors.primary}
              labelStyle={styles.selectLabel}
            />
          </View>
        ))
      )}
      {result.hasMore && (
        <View
          style={[
            styles.messageCard,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            More matches are available for this phone number.
          </Text>
        </View>
      )}
    </View>
  );
}

function SearchPeople({
  tenantId,
  workspaceId,
  canSearch,
  canCreate,
  onSelect,
  onCreate,
}: {
  tenantId: string;
  workspaceId: string;
  canSearch: boolean;
  canCreate: boolean;
  onSelect: (person: PersonCandidate) => void;
  onCreate: () => void;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const [phone, setPhone] = useState("");
  const [searching, setSearching] = useState(false);

  const search = async () => {
    const phoneDigits = phone.replace(/\D/g, "");
    const hasPhone = phoneDigits.length > 0;
    const validPhone = /^[79]\d{8}$/.test(phoneDigits);

    if (!hasPhone) {
      Toast.show({
        type: "error",
        text1: "Enter a phone number",
        text2: "Enter all nine local digits to search.",
      });
      return;
    }
    if (hasPhone && !validPhone) {
      Toast.show({
        type: "error",
        text1: "Phone number is incomplete",
        text2: "Enter all nine local digits to search by phone.",
      });
      return;
    }
    setSearching(true);
    try {
      const result = await apiRequest<PersonLookupResult>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/persons/lookup?workspaceId=${encodeURIComponent(workspaceId)}&excludeWorkspaceId=${encodeURIComponent(workspaceId)}`,
        {
          method: "POST",
          data: {
            phone: `+251${phoneDigits}`,
            limit: 20,
          },
        },
      );
      openBottomSheet({
        title: "Search results",
        snapPoints: ["100%"],
        fitToContents: true,
        containerStyle: {
          body: {
            flex: 1,
            backgroundColor: colors.surface,
            paddingHorizontal: 16,
          },
          header: {
            paddingHorizontal: 5,
          },
        },
        children: (
          <SearchResults
            result={result}
            canCreate={canCreate}
            onSelect={onSelect}
            onCreate={onCreate}
          />
        ),
      });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Search failed",
        text2: errorText(error),
      });
    } finally {
      setSearching(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header title="Add member" />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <StepProgress activeStep={1} />
        <View
          style={[
            styles.introCard,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.eyebrow, { color: colors.primary }]}
          >
            ADD A MEMBER
          </Text>
          <Text
            disableTranslation
            style={[styles.title, { color: colors.onSurface }]}
          >
            Find a person
          </Text>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {canSearch
              ? "Search by phone number to find people already recorded for your organization."
              : "You can create a new person and then register their membership."}
          </Text>
        </View>
        {canSearch && (
          <View
            style={[
              styles.searchCard,
              { backgroundColor: colors.surface, borderColor: colors.outline },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.sectionTitle, { color: colors.onSurface }]}
            >
              Search existing people
            </Text>
            <PhoneNumberInput
              label="Phone number"
              value={phone}
              onChangeText={(value) => {
                setPhone(value);
              }}
              mode={textInputMode.OUTLINE}
              maxLength={9}
              keyboardType="phone-pad"
              autoFocus
              style={{ marginTop: 0, marginBottom: 0 }}
            />

            <Button
              title="Search people"
              onPress={() => void search()}
              loading={searching}
              disabled={searching}
              icon={() => <Search size={15} color={colors.onPrimary} />}
              iconPosition="leading"
              style={styles.action}
              contentStyle={{ height: 48 }}
              textColor={colors.onPrimary}
              labelStyle={{ fontSize: scale(13) }}
            />
          </View>
        )}

        {canCreate && (
          <Button
            title="Create new person"
            onPress={onCreate}
            mode={buttonMode.OUTLINE}
            tranparent
            icon={() => <UserRoundPlus size={15} color={colors.primary} />}
            iconPosition="leading"
            style={{ ...styles.action, borderColor: colors.outline }}
            textColor={colors.primary}
            contentStyle={{ height: 48 }}
            labelStyle={{ fontSize: scale(13) }}
          />
        )}
      </ScrollView>
    </View>
  );
}

export default function AddMember() {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["edir-workspace", tenantId],
    queryFn: () => loadEdirData(tenantId!),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const [step, setStep] = useState<Step>("search");
  const [person, setPerson] = useState<PersonCandidate>();
  const [saving, setSaving] = useState(false);

  const joinDateSchema = useMemo(() => {
    const serverDate = data?.serverDate;
    const effectiveDate = data?.workspace?.rule?.effectiveFrom.slice(0, 10);
    return z.object({
      joinDate: z.iso
        .date()
        .refine(
          (value) => serverDate != null && value <= serverDate,
          "Joining date cannot be in the future.",
        )
        .refine(
          (value) => !effectiveDate || value >= effectiveDate,
          "Joining date must be on or after registration settings take effect.",
        ),
    });
  }, [data?.serverDate, data?.workspace?.rule?.effectiveFrom]);

  const createPerson = async (values: PersonFormValues) => {
    if (!tenantId) return;
    setSaving(true);
    try {
      const body = Object.fromEntries(
        Object.entries(values)
          .map(([key, value]) => [key, value.trim()])
          .filter(([key, value]) => key === "givenName" || value !== ""),
      );
      if (typeof body.phone === "string") {
        body.phone = `+251${body.phone.replace(/\D/g, "").replace(/^0/, "")}`;
      }
      const created = await apiRequest<PersonIdentity>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/persons`,
        { method: "POST", data: body },
      );
      setPerson(created);
      setStep("register");
    } catch (createError) {
      Toast.show({
        type: "error",
        text1: "Could not create person",
        text2: errorText(createError),
      });
    } finally {
      setSaving(false);
    }
  };

  const registerMembership = async (values: RegistrationValues) => {
    const workspace = data?.workspace;
    if (!tenantId || !workspace || !person) return;
    setSaving(true);
    try {
      await apiRequest<Membership>(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspace.workspaceId)}/memberships`,
        {
          method: "POST",
          data: { personId: person.personId, joinDate: values.joinDate },
        },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-workspace", tenantId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-members", tenantId, workspace.workspaceId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: "Member added",
        text2: "The next member number was assigned automatically.",
      });
      router.back();
    } catch (registerError) {
      Toast.show({
        type: "error",
        text1: "Could not add member",
        text2: errorText(registerError),
      });
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (error || !data?.workspace || !tenantId) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title="Add member" />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            Could not load the active Edir workspace.
          </Text>
          <Button
            title="Go back"
            onPress={() => router.back()}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        </View>
      </View>
    );
  }
  if (!data.actions?.register) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title="Add member" />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            You do not have permission to register members in this Edir.
          </Text>
        </View>
      </View>
    );
  }
  if (data.workspace.status !== "ACTIVE") {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title="Add member" />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            This Edir workspace is not active yet. Complete its registration
            settings before adding members.
          </Text>
        </View>
      </View>
    );
  }
  if (!data.serverDate) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title="Add member" />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            Could not get the current date from the server. Try again before
            adding a member.
          </Text>
          <Button
            title="Try again"
            onPress={() => void refetch()}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        </View>
      </View>
    );
  }
  if (!data.actions.findPerson && !data.actions.createPerson) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title="Add member" />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            You do not have permission to find or create people.
          </Text>
        </View>
      </View>
    );
  }

  if (step === "search") {
    return (
      <SearchPeople
        tenantId={tenantId}
        workspaceId={data.workspace.workspaceId}
        canSearch={data.actions.findPerson}
        canCreate={data.actions.createPerson}
        onSelect={(selected) => {
          setPerson(selected);
          setStep("register");
        }}
        onCreate={() => setStep("create")}
      />
    );
  }

  if (step === "create") {
    return (
      <FormWrapper<PersonFormValues>
        headerTitle="Create a person"
        defaultValues={personDefaults}
        schema={personSchema}
        fields={personFields}
        buttonTitle="Create & continue"
        loading={saving}
        disabled={saving}
        topElement={
          <View style={styles.formIntro}>
            <StepProgress activeStep={2} />
            <View
              style={[
                styles.introCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outline,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.eyebrow, { color: colors.primary }]}
              >
                PERSON DETAILS
              </Text>
              <Text
                disableTranslation
                style={[styles.sectionTitle, { color: colors.onSurface }]}
              >
                Create a person
              </Text>
              <Text
                disableTranslation
                style={[styles.body, { color: colors.onSurfaceVariant }]}
              >
                Record the person details, then register their membership.
              </Text>
            </View>
            <Button
              title="Back to search"
              onPress={() => setStep("search")}
              mode={buttonMode.TEXT}
              tranparent
              style={styles.backToSearch}
              icon={() => <ArrowLeft size={15} color={colors.primary} />}
              iconPosition="leading"
              textColor={colors.primary}
              contentStyle={{ height: 48 }}
              labelStyle={{ fontSize: scale(13) }}
            />
          </View>
        }
        onSubmit={(values) => void createPerson(values)}
        onSuccess={() => {}}
        onError={(createError) => {
          Toast.show({
            type: "error",
            text1: "Could not create person",
            text2: errorText(createError),
          });
        }}
      />
    );
  }

  const registrationFields: FieldConfig<RegistrationValues>[] = [
    {
      name: "joinDate",
      element: JoiningDatePicker,
      props: {
        earliestDate: data.workspace.rule?.effectiveFrom.slice(0, 10),
        latestDate: data.serverDate,
      },
    },
  ];

  return (
    <FormWrapper<RegistrationValues>
      headerTitle="Register membership"
      defaultValues={{ joinDate: data.serverDate }}
      schema={joinDateSchema}
      fields={registrationFields}
      buttonTitle="Add member"
      loading={saving}
      disabled={saving}
      topElement={
        <View style={styles.formIntro}>
          <StepProgress activeStep={3} />
          <View
            style={[
              styles.introCard,
              { backgroundColor: colors.surface, borderColor: colors.outline },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.eyebrow, { color: colors.primary }]}
            >
              SELECTED PERSON
            </Text>
            <Text
              disableTranslation
              style={[styles.selectedName, { color: colors.onSurface }]}
            >
              {person ? personName(person) : ""}
            </Text>
            <Text
              disableTranslation
              style={[styles.body, { color: colors.onSurfaceVariant }]}
            >
              BIQUEDIR assigns the next member number when registration
              succeeds.
            </Text>
          </View>
          <Button
            title="Change person"
            onPress={() => setStep("search")}
            mode={buttonMode.TEXT}
            tranparent
            style={styles.backToSearch}
            icon={() => <RefreshCcw size={15} color={colors.primary} />}
            iconPosition="leading"
            textColor={colors.primary}
            contentStyle={{ height: 48 }}
            labelStyle={{ fontSize: scale(13) }}
          />
        </View>
      }
      onSubmit={(values) => void registerMembership(values)}
      onSuccess={() => {}}
      onError={(registerError) => {
        Toast.show({
          type: "error",
          text1: "Could not add member",
          text2: errorText(registerError),
        });
      }}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 32,
    gap: 16,
  },
  formIntro: {
    gap: 16,
  },
  introCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 8,
  },
  searchCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  resultsContent: {
    flex: 1,
    gap: 12,
    paddingBottom: 24,
  },
  candidateList: {
    gap: 12,
  },
  messageCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 4,
  },
  stepProgress: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  stepItem: {
    alignItems: "center",
    gap: 6,
  },
  stepNumber: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumberText: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  stepLabel: {
    fontSize: scale(10),
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  title: {
    fontSize: scale(17),
    lineHeight: scale(23),
    fontFamily: "PlusJakartaSansBold",
  },
  sectionTitle: {
    fontSize: scale(12),
    lineHeight: scale(20),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  selectedName: {
    fontSize: scale(16),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(21),
  },
  searchHint: {
    fontSize: scale(11),
    lineHeight: scale(17),
    marginTop: -4,
  },
  datePickerField: {
    gap: 6,
  },
  datePickerLabel: {
    fontSize: scale(12),
    marginBottom: 4,
  },
  datePickerButton: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  datePickerValue: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSans",
  },
  datePickerError: {
    fontSize: scale(11),
    lineHeight: scale(16),
    marginLeft: 12,
  },
  candidate: {
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  },
  candidateName: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  action: {
    marginBottom: 0,
  },
  selectButton: {
    marginBottom: 0,
    alignSelf: "flex-end",
    width: 120,
  },
  selectContent: {
    height: 38,
  },
  selectLabel: {
    fontSize: scale(12),
  },
  eyebrow: {
    fontSize: scale(10),
    letterSpacing: 1.5,
    fontFamily: "PlusJakartaSansBold",
  },
  backToSearch: {
    alignSelf: "flex-start",
    marginBottom: 0,
    marginLeft: -8,
  },
});
