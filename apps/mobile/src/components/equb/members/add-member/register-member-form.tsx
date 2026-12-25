import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import Toast from "@/src/utils/toast";
import {
  MemberRegistrationComplete,
  memberFullName,
} from "@/src/components/common/member-registration";
import { Banner } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import i18n from "@/i18n";
import type { PersonIdentity } from "../../../../../../../packages/contracts/src/platform/person";
import { useState } from "react";
import { z } from "zod";
import { SavingPlanField } from "../fields/saving-plan-field";
import {
  emailField,
  profileShape,
  roleField,
  savingPlanSchema,
} from "../member-form-schema";
import { enrollParticipant, updateProfile } from "../members-data";
import {
  emptySavingPlan,
  isShared,
  positionCountOf,
  resolvedName,
  type MemberResolution,
  type MembersScope,
  type SavingPlan,
} from "../types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import { getErrorMessage } from "@/src/utils/error-message";

type RegisterValues = {
  name: string;
  phone: string;
  alternatePhone: string;
  email: string;
  identityType: string;
  identityValue: string;
  role: string;
  saving: SavingPlan;
};

const registerSchema = z.object({
  name: z.string(),
  phone: z.string(),
  alternatePhone: z.string(),
  email: profileShape.email,
  identityType: z.string(),
  identityValue: z.string(),
  role: profileShape.role,
  saving: savingPlanSchema("add"),
});

// Step three: choose the member's role and how they save.
export function RegisterMemberForm({
  scope,
  resolution,
  createdPerson,
  onChangePerson,
  capacity,
  holders,
  officerRoles,
  onDone,
}: {
  scope: MembersScope;
  resolution: MemberResolution;
  createdPerson?: PersonIdentity;
  onChangePerson: () => void;
  capacity: number;
  holders: Map<number, { name: string }>;
  officerRoles?: string[];
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [registeredMember, setRegisteredMember] = useState<{
    id: string;
    name: string;
    avatarUri?: string | null;
  }>();
  const name = createdPerson
    ? memberFullName(createdPerson)
    : resolvedName(resolution);
  const phone =
    createdPerson?.phone ?? resolution.user?.phone ?? resolution.phone;
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?";
  const savedEmail = createdPerson?.email ?? resolution.user?.email ?? "";

  const fields: FieldConfig<RegisterValues>[] = [
    ...(!createdPerson ? [emailField<RegisterValues>()] : []),
    roleField<RegisterValues>({ officerRoles }),
    {
      name: "saving",
      element: SavingPlanField,
      props: { mode: "add", capacity, holders },
    },
  ];

  async function register(values: RegisterValues) {
    setSaving(true);
    try {
      const person = createdPerson ?? resolution.user;
      if (!person) throw new Error("Member details are missing. Start again.");
      const plan = values.saving;
      const shared = isShared(plan);
      const enrolled = await enrollParticipant(scope, {
        userId: person.userId,
        participationNos: [...plan.positions].sort((a, b) => a - b),
        positionCount: positionCountOf(plan),
        contributionFraction: shared ? Number(plan.holderShare) : 1,
        ...(shared && plan.shareHolders.length
          ? {
              shareHolders: plan.shareHolders.map((row) => ({
                name: row.name.trim(),
                contributionFraction: Number(row.share),
              })),
            }
          : {}),
      });
      const emailChanged = values.email.trim() !== savedEmail;
      if (emailChanged || (values.role && values.role !== "Member")) {
        await updateProfile(scope, enrolled.cycleParticipationId, {
          name,
          phone,
          ...(emailChanged ? { email: values.email.trim() } : {}),
          ...(values.role && values.role !== "Member"
            ? { role: values.role }
            : {}),
        });
      }
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.members.memberAddedToThisCycle),
      });
      setRegisteredMember({
        id: enrolled.cycleParticipationId,
        name,
        avatarUri: enrolled.avatarUri,
      });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.members.couldNotAddMember),
        text2: getErrorMessage(error, translateKey(en.common.tryAgain)),
      });
    } finally {
      setSaving(false);
    }
  }

  if (registeredMember) {
    return (
      <MemberRegistrationComplete
        tenantId={scope.tenantId}
        name={registeredMember.name}
        avatarUri={registeredMember.avatarUri}
        uploadUrl={`/api/equb/tenants/${encodeURIComponent(scope.tenantId)}/workspaces/${encodeURIComponent(scope.workspaceId)}/cycles/${encodeURIComponent(scope.cycleId)}/participants/${encodeURIComponent(registeredMember.id)}/avatar`}
        onDone={onDone}
      />
    );
  }

  const notice = createdPerson
    ? i18n.t(
        translateKey(
          en.equb.members.personDetailsSavedChooseRoleAndSavingsPlan,
        ),
      )
    : resolution.status === "IN_TENANT"
      ? `${name} is already in this organization — their details stay as they are.`
      : resolution.status === "ACCOUNT_ELSEWHERE"
        ? `${name} already has an account (${resolution.phone}). We'll link it, so they keep one profile across all organizations.`
        : "Add this person to the cycle.";

  return (
    <FormWrapper<RegisterValues>
      headerTitle={translateKey(en.members.addMember)}
      defaultValues={{
        name,
        phone,
        alternatePhone: resolution.user?.alternatePhone ?? "",
        email: savedEmail,
        identityType: "",
        identityValue: "",
        role: "Member",
        saving: emptySavingPlan,
      }}
      schema={registerSchema}
      fields={fields}
      buttonTitle={i18n.t(translateKey(en.members.addToThisProduct), {
        product: "Equb",
      })}
      loading={saving}
      disabled={saving}
      onGoBack={onChangePerson}
      onSubmit={(values) => void register(values)}
      onSuccess={() => {}}
      onError={() => {}}
      backInHeader
      submitButtonPosition="footer"
      topElement={
        <View style={styles.top}>
          <Banner
            tone={createdPerson ? "success" : "primary"}
            message={notice}
          />
          <View
            style={[
              styles.personCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <View
              style={[
                styles.avatar,
                { backgroundColor: colors.primaryContainer },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.initials, { color: colors.primary }]}
              >
                {initials}
              </Text>
            </View>
            <View style={styles.personText}>
              <Text
                disableTranslation
                style={[styles.eyebrow, { color: colors.onSurfaceVariant }]}
              >
                {i18n.t(translateKey(en.edir.selectedPERSON))}
              </Text>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.personName, { color: colors.onSurface }]}
              >
                {name}
              </Text>
              {phone ? (
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[
                    styles.personPhone,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {localPhone(phone)}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={onChangePerson}
              hitSlop={8}
            >
              <Text
                disableTranslation
                style={[styles.changeText, { color: colors.primary }]}
              >
                {i18n.t(translateKey(en.edir.changePerson))}
              </Text>
            </Pressable>
          </View>
        </View>
      }
    />
  );
}

function localPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  const local = digits.startsWith("251") ? digits.slice(3) : digits;
  return local ? `0${local.replace(/^0/, "")}` : phone;
}

const styles = StyleSheet.create({
  top: { gap: 12, marginBottom: 4 },
  personCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  avatar: {
    width: scale(38),
    height: scale(38),
    borderRadius: scale(19),
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  personText: { flex: 1, minWidth: 0, gap: 1 },
  eyebrow: {
    fontSize: scale(9.5),
    letterSpacing: 1,
    fontFamily: "PlusJakartaSansBold",
  },
  personName: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  personPhone: { fontSize: scale(11) },
  changeText: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansBold",
  },
});
