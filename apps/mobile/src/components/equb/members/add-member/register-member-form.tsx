import { FormWrapper, type FieldConfig } from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import Toast from "@/src/utils/toast";
import { useMemo, useState } from "react";
import { useTheme } from "react-native-paper";
import { z } from "zod";
import { SavingPlanField } from "../fields/saving-plan-field";
import { checkIdentity, emailField, personFields, profileShape, roleField, savingPlanSchema } from "../member-form-schema";
import { createPerson, enrollParticipant, updateProfile } from "../members-data";
import {
  emptySavingPlan,
  isShared,
  positionCountOf,
  resolvedName,
  toE164,
  type MemberResolution,
  type MembersScope,
  type SavingPlan,
} from "../types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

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

function registerSchema(isNew: boolean) {
  const saving = savingPlanSchema("add");
  if (!isNew) {
    // Existing accounts keep their details, except for an optional email update.
    return z.object({
      name: z.string(),
      phone: z.string(),
      alternatePhone: z.string(),
      email: profileShape.email,
      identityType: z.string(),
      identityValue: z.string(),
      role: profileShape.role,
      saving,
    });
  }
  return z.object({ ...profileShape, saving }).superRefine(checkIdentity);
}

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    givenName: parts[0],
    fatherName: parts[1],
    grandfatherName: parts.slice(2).join(" ") || undefined,
  };
}

// Step two of adding a member: the person (new ones only), their role, how
// they save, and which positions they take.
export function RegisterMemberForm({
  scope,
  resolution,
  capacity,
  holders,
  officerRoles,
  onDone,
}: {
  scope: MembersScope;
  resolution: MemberResolution;
  capacity: number;
  holders: Map<number, { name: string }>;
  officerRoles?: string[];
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [identityUploading, setIdentityUploading] = useState(false);
  const isNew = resolution.status === "NEW";
  const schema = useMemo(() => registerSchema(isNew), [isNew]);
  const name = resolvedName(resolution);

  const fields: FieldConfig<RegisterValues>[] = [
    ...(isNew
      ? personFields<RegisterValues>(scope.tenantId, setIdentityUploading)
      : [emailField<RegisterValues>()]),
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
      const phone = isNew ? toE164(values.phone) : resolution.phone;
      const alternatePhone = values.alternatePhone ? toE164(values.alternatePhone) : "";
      // An existing account is referenced, not created again: one account per number.
      const person = resolution.user
        ? { userId: resolution.user.userId }
        : await createPerson(scope, {
            ...Object.fromEntries(
              Object.entries(splitName(values.name)).filter(([, value]) => value),
            ),
            phone,
            ...(alternatePhone ? { alternatePhone } : {}),
            ...(values.email.trim() ? { email: values.email.trim() } : {}),
            ...(values.identityType && values.identityValue.trim()
              ? { identityType: values.identityType, identityValue: values.identityValue.trim() }
              : {}),
          });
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
      const emailChanged = values.email.trim() !== (resolution.user?.email ?? "");
      if ((!isNew && emailChanged) || (values.role && values.role !== "Member")) {
        // Keep an existing account's name and phone unless those fields are edited here.
        await updateProfile(scope, enrolled.cycleParticipationId, {
          name: isNew ? values.name.trim() : name,
          phone,
          ...(alternatePhone ? { alternatePhone } : {}),
          ...(emailChanged ? { email: values.email.trim() } : {}),
          ...(values.role && values.role !== "Member" ? { role: values.role } : {}),
        });
      }
      Toast.show({ type: "success", text1: translateKey(en.equb.members.memberAddedToThisCycle) });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  const notice =
    resolution.status === "IN_TENANT"
      ? `${name} is already in this organization — their details stay as they are.`
      : resolution.status === "ACCOUNT_ELSEWHERE"
        ? `${name} already has an account (${resolution.phone}). We'll link it, so they keep one profile across all organizations.`
        : "No account uses this number yet, so a new member will be registered.";

  return (
    <FormWrapper<RegisterValues>
      headerTitle={translateKey(en.members.addMember)}
      defaultValues={{
        name: "",
        phone: resolution.phone,
        alternatePhone: "",
        email: resolution.user?.email ?? "",
        identityType: "",
        identityValue: "",
        role: "Member",
        saving: emptySavingPlan,
      }}
      schema={schema}
      fields={fields}
      buttonTitle={isNew ? "Register member" : "Add to this cycle"}
      loading={saving}
      disabled={saving || identityUploading}
      onSubmit={(values) => void register(values)}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <Text
          disableTranslation
          className="rounded-xl p-3 text-sm"
          style={{ backgroundColor: colors.secondaryContainer, color: colors.onSecondaryContainer }}
        >
          {notice}
        </Text>
      }
    />
  );
}
