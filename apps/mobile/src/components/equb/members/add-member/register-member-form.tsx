import { FormWrapper, type FieldConfig } from "@/src/components/forms/form-wrapper";
import Toast from "@/src/utils/toast";
import {
  MemberRegistrationComplete,
  MemberRegistrationStepHeader,
  memberFullName,
} from "@/src/components/common/member-registration";
import type { PersonIdentity } from "../../../../../../../packages/contracts/src/platform/person";
import { useState } from "react";
import { z } from "zod";
import { SavingPlanField } from "../fields/saving-plan-field";
import { emailField, profileShape, roleField, savingPlanSchema } from "../member-form-schema";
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
  const savedEmail =
    createdPerson?.email ?? resolution.user?.email ?? "";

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
          ...(values.role && values.role !== "Member" ? { role: values.role } : {}),
        });
      }
      Toast.show({ type: "success", text1: translateKey(en.equb.members.memberAddedToThisCycle) });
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
    ? translateKey(en.equb.members.personDetailsSavedChooseRoleAndSavingsPlan)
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
      buttonTitle={translateKey(en.equb.members.addToThisCycle)}
      loading={saving}
      disabled={saving}
      onGoBack={onChangePerson}
      onSubmit={(values) => void register(values)}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <MemberRegistrationStepHeader
          eyebrow={translateKey(en.edir.selectedPERSON)}
          title={name}
          description={notice}
          actionLabel={translateKey(en.edir.changePerson)}
          onAction={onChangePerson}
        />
      }
    />
  );
}
