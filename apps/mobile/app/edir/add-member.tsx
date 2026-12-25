import { Index as Header } from "@/src/components/common/header";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import {
  MemberPersonRegistrationForm,
  MemberPhoneLookupScreen,
  MemberRegistrationComplete,
  MemberRegistrationStepHeader,
} from "@/src/components/common/member-registration";
import Button, { buttonMode } from "@/src/components/ui/button";
import {
  textInputMode,
  PhoneNumberInput,
} from "@/src/components/ui/text-inputs";
import { StaticSelect } from "@/src/components/common/static-select";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useTenantStore } from "@/src/store/tenant.store";
import { loadEdirData } from "@/src/components/edir/data";
import type { Membership } from "../../../../packages/contracts/src/edir";
import type { PersonCandidate } from "../../../../packages/contracts/src/platform/person";
import * as EdirValidation from "../../../../packages/validation/src/edir/index";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { CalendarDays } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { DatePickerModal } from "react-native-paper-dates";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

type Step = "search" | "create" | "register";
type RegistrationValues = {
  phone: string;
  joinDate: string;
  role: Membership["role"];
};
type MemberResolution = {
  status: "IN_TENANT" | "ACCOUNT_ELSEWHERE" | "NEW";
  phone: string;
  alreadyEnrolled?: boolean;
  enrolledLabel?: string | null;
  user?: {
    userId: string;
    givenName: string | null;
    fatherName: string | null;
    grandfatherName: string | null;
  };
};

function personName(person: PersonCandidate) {
  return [person.givenName, person.fatherName, person.grandfatherName]
    .filter(Boolean)
    .join(" ");
}

function errorText(error: unknown) {
  return getErrorMessage(
    error,
    translateKey(
      en.edir.governance.pleaseTryAgain,
      "edir.governance.pleaseTryAgain",
    ),
  );
}

function localPhoneNumber(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("251")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

function e164Phone(value: string) {
  return `+251${localPhoneNumber(value)}`;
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
  latestDate?: string;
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
        {translateKey(en.edir.joiningDate)}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={i18n.t(translateKey(en.edir.chooseJoiningDate))}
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
          {value || translateKey(en.edir.selectJoiningDate)}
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
          endDate: latestDate ? dateFromIso(latestDate) : undefined,
        }}
        allowEditing={false}
      />
    </View>
  );
}

function SearchPeople({
  tenantId,
  workspaceId,
  canSearch,
  canCreate,
  initialPhone,
  onCreate,
  onPhoneResolved,
}: {
  tenantId: string;
  workspaceId: string;
  canSearch: boolean;
  canCreate: boolean;
  initialPhone: string;
  onCreate: (phoneDigits: string) => void;
  onPhoneResolved: (resolution: MemberResolution) => void;
}) {
  const [searching, setSearching] = useState(false);

  const search = async (phoneDigits: string) => {
    setSearching(true);
    try {
      const result = await apiRequest<MemberResolution>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/members/resolve/EDIR`,
        {
          method: "POST",
          data: {
            phone: `+251${phoneDigits}`,
            scopeId: workspaceId,
          },
        },
      );
      onPhoneResolved(result);
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.searchFailed),
        text2: errorText(error),
      });
    } finally {
      setSearching(false);
    }
  };

  return (
    <MemberPhoneLookupScreen
      canSearch={canSearch}
      canCreate={canCreate}
      loading={searching}
      initialPhone={initialPhone}
      onSearch={(phoneDigits) => void search(phoneDigits)}
      onCreate={onCreate}
    />
  );
}

export default function AddMember() {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const tenant = useTenantStore((state) => state.tenant);
  const tenantId = tenant?.id;
  const selectedWorkspaceId = tenant?.workspaceId;
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
    queryFn: () => loadEdirData(tenantId!, selectedWorkspaceId),
    enabled: Boolean(tenantId),
    retry: false,
  });
  const [step, setStep] = useState<Step>("search");
  const [person, setPerson] = useState<PersonCandidate>();
  const [registrationPhone, setRegistrationPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [registeredMember, setRegisteredMember] = useState<{
    membershipId: string;
    name: string;
    avatarUri?: string | null;
  }>();

  const joinDateSchema = useMemo(() => {
    const minimumDate =
      data?.members?.capacity?.minimumRegistrationDate ??
      data?.workspace?.rule?.effectiveFrom.slice(0, 10);
    const maximumDate = data?.members?.capacity?.maximumRegistrationDate;
    return z.object({
      phone: z
        .string()
        .regex(
          /^[79]\d{8}$/,
          translateKey(en.equb.members.enterAValidEthiopianPhoneNumber),
        ),
      joinDate: z.iso
        .date()
        .refine(
          (value) => !minimumDate || value >= minimumDate,
          translateKey(
            en.edir.joiningDateMustBeOnOrAfterRegistrationSettingsTakeEffect,
          ),
        )
        .refine(
          (value) => !maximumDate || value <= maximumDate,
          "The joining date is outside this EDIR plan's registration window.",
        ),
      role: z.enum(["CHAIRPERSON", "SECRETARY", "COLLECTOR", "MEMBER"]),
    });
  }, [
    data?.members?.capacity?.minimumRegistrationDate,
    data?.members?.capacity?.maximumRegistrationDate,
    data?.workspace?.rule?.effectiveFrom,
  ]);

  const registerMembership = async (values: RegistrationValues) => {
    const workspace = data?.workspace;
    if (!tenantId || !workspace || !person) return;
    setSaving(true);
    try {
      const phone = e164Phone(values.phone);
      const resolution = await apiRequest<MemberResolution>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/members/resolve/EDIR`,
        {
          method: "POST",
          data: { phone, scopeId: workspace.workspaceId },
        },
      );
      if (resolution.alreadyEnrolled) {
        throw new Error(
          resolution.enrolledLabel
            ? `This number is already ${resolution.enrolledLabel} of this Edir.`
            : "This number is already a member of this Edir.",
        );
      }
      if (resolution.status === "NEW" && person.userId) {
        throw new Error(
          "That phone number is not linked to the selected person. Use the existing member's phone number or create a new person.",
        );
      }
      if (
        resolution.user &&
        person.userId &&
        resolution.user.userId !== person.userId
      ) {
        throw new Error(
          "The phone number belongs to a different person. Check the number and selected person.",
        );
      }
      const parsed = EdirValidation.MembershipCreate.safeParse({
        phone: resolution.phone,
        joinDate: values.joinDate,
        role: values.role,
      });
      if (!parsed.success) {
        throw new Error(
          parsed.error.issues[0]?.message ?? "Review the membership details.",
        );
      }
      const membership = await apiRequest<Membership>(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspace.workspaceId)}/memberships`,
        { method: "POST", data: parsed.data },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["edir-members", tenantId, workspace.workspaceId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.members.memberAdded),
        text2: translateKey(
          en.edir.theNextMemberNumberWasAssignedAutomatically,
        ),
      });
      setRegisteredMember({
        membershipId: membership.membershipId,
        name: personName(person),
        avatarUri: membership.person?.avatarUri,
      });
    } catch (registerError) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.couldNotAddMember),
        text2: errorText(registerError),
      });
    } finally {
      setSaving(false);
    }
  };

  if (registeredMember && tenantId && data?.workspace) {
    return (
      <MemberRegistrationComplete
        tenantId={tenantId}
        name={registeredMember.name}
        avatarUri={registeredMember.avatarUri}
        uploadUrl={`/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(data.workspace.workspaceId)}/memberships/${encodeURIComponent(registeredMember.membershipId)}/avatar`}
        onDone={async () => {
          await Promise.all([
            queryClient.invalidateQueries({
              queryKey: ["edir-workspace", tenantId, selectedWorkspaceId],
            }),
            queryClient.invalidateQueries({
              queryKey: ["edir-members", tenantId, data.workspace.workspaceId],
            }),
          ]);
          router.back();
        }}
      />
    );
  }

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
        <Header title={translateKey(en.members.addMember)} />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.couldNotLoadTheActiveEdirWorkspace)}
          </Text>
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void refetch()}
            loading={saving}
            disabled={saving}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
          <Button
            title={translateKey(en.common.goBack)}
            onPress={() => router.back()}
            mode={buttonMode.TEXT}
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
        <Header title={translateKey(en.members.addMember)} />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(
              en.edir.youDoNotHavePermissionToRegisterMembersInThisEdir,
            )}
          </Text>
        </View>
      </View>
    );
  }
  if (data.workspace.status !== "ACTIVE") {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.members.addMember)} />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(
              en.edir
                .thisEdirWorkspaceIsNotActiveYetCompleteItsRegistrationSettingsBeforeAddingMembers,
            )}
          </Text>
        </View>
      </View>
    );
  }
  const capacity = data.members?.capacity;
  if (capacity?.maximum != null && capacity.activeCount >= capacity.maximum) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.members.addMember)} />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            This EDIR plan has reached its limit of {capacity.maximum} members.
          </Text>
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void refetch()}
            loading={saving}
            disabled={saving}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
          <Button
            title={translateKey(en.common.goBack)}
            onPress={() => router.back()}
            mode={buttonMode.TEXT}
            tranparent
            textColor={colors.primary}
          />
        </View>
      </View>
    );
  }
  if (!data.serverDate) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.members.addMember)} />
        <View style={styles.center}>
          <Text style={[styles.body, { color: colors.onSurfaceVariant }]}>
            {translateKey(
              en.edir
                .couldNotGetTheCurrentDateFromTheServerTryAgainBeforeAddingAMember,
            )}
          </Text>
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void refetch()}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        </View>
      </View>
    );
  }
  if (!data.actions?.findPerson && !data.actions?.createPerson) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header title={translateKey(en.members.addMember)} />
        <View style={styles.center}>
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.youDoNotHavePermissionToFindOrCreatePeople)}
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
        canSearch={Boolean(data.actions?.findPerson)}
        canCreate={Boolean(data.actions?.createPerson)}
        initialPhone={registrationPhone}
        onPhoneResolved={(resolution) => {
          if (resolution.alreadyEnrolled) {
            Toast.show({
              type: "error",
              text1: resolution.enrolledLabel
                ? `This number is already ${resolution.enrolledLabel} of this Edir.`
                : "This number is already a member of this Edir.",
            });
            return;
          }
          setRegistrationPhone(resolution.phone);
          if (resolution.status === "NEW") {
            if (!data.actions?.createPerson) {
              Toast.show({
                type: "error",
                text1:
                  "You can register existing people but cannot create a new person.",
              });
              return;
            }
            setPerson(undefined);
            setStep("create");
            return;
          }
          if (!resolution.user) {
            Toast.show({
              type: "error",
              text1: "We couldn't load the existing account. Try again.",
            });
            return;
          }
          setPerson({
            userId: resolution.user.userId,
            givenName: resolution.user.givenName ?? resolution.phone,
            fatherName: resolution.user.fatherName ?? undefined,
            grandfatherName: resolution.user.grandfatherName ?? undefined,
          });
          setStep("register");
        }}
        onCreate={(phoneDigits) => {
          setRegistrationPhone(phoneDigits);
          setStep("create");
        }}
      />
    );
  }

  if (step === "create") {
    return (
      <MemberPersonRegistrationForm
        tenantId={tenantId}
        phone={registrationPhone}
        onBack={() => setStep("search")}
        onCreated={(created) => {
          setPerson(created);
          setRegistrationPhone(created.phone ?? registrationPhone);
          setStep("register");
        }}
      />
    );
  }

  const registrationFields: FieldConfig<RegistrationValues>[] = [
    {
      name: "phone",
      element: PhoneNumberInput,
      props: {
        label: translateKey(en.equb.members.phoneNumber),
        mode: textInputMode.OUTLINE,
        maxLength: 9,
        keyboardType: "phone-pad",
      },
    },
    {
      name: "joinDate",
      element: JoiningDatePicker,
      props: {
        earliestDate:
          data.members?.capacity?.minimumRegistrationDate ??
          data.workspace.rule?.effectiveFrom.slice(0, 10),
        latestDate:
          data.members?.capacity?.maximumRegistrationDate ?? undefined,
      },
    },
    {
      name: "role",
      element: StaticSelect,
      props: {
        label: "EDIR role",
        placeholder: "Select a role",
        options: [
          { value: "MEMBER", label: "Member" },
          { value: "COLLECTOR", label: "Collector" },
          { value: "SECRETARY", label: "Secretary" },
          { value: "CHAIRPERSON", label: "Chairperson" },
        ],
      },
    },
  ];

  const minimumDate =
    data.members?.capacity?.minimumRegistrationDate ??
    data.workspace.rule?.effectiveFrom.slice(0, 10);
  const earliestJoinDate =
    minimumDate && data.serverDate < minimumDate
      ? minimumDate
      : data.serverDate;
  const latestDate = data.members?.capacity?.maximumRegistrationDate;
  const defaultJoinDate =
    latestDate && earliestJoinDate > latestDate ? latestDate : earliestJoinDate;

  return (
    <FormWrapper<RegistrationValues>
      headerTitle={translateKey(en.members.addMember)}
      defaultValues={{
        phone: localPhoneNumber(registrationPhone),
        joinDate: defaultJoinDate,
        role: "MEMBER",
      }}
      schema={joinDateSchema}
      fields={registrationFields}
      buttonTitle={i18n.t(translateKey(en.members.addToThisProduct), {
        product: "Edir",
      })}
      loading={saving}
      disabled={saving}
      onGoBack={() => setStep("search")}
      topElement={
        <MemberRegistrationStepHeader
          eyebrow={translateKey(en.edir.selectedPERSON)}
          title={person ? personName(person) : ""}
          description={translateKey(
            en.edir.biquedirAssignsTheNextMemberNumberWhenRegistrationSucceeds,
          )}
          actionLabel={translateKey(en.edir.changePerson)}
          onAction={() => setStep("search")}
        />
      }
      onSubmit={(values) => void registerMembership(values)}
      onSuccess={() => {}}
      onError={(registerError) => {
        Toast.show({
          type: "error",
          text1: translateKey(en.edir.couldNotAddMember),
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
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(21),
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
});
