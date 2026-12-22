import { PhoneNumberInput, TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { StaticSelect } from "@/src/components/common/static-select";
import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import type { FieldConfig } from "@/src/components/forms/form-wrapper";
import type { FieldValues } from "react-hook-form";
import { z } from "zod";
import {
  identifierOptions,
  positionCountOf,
  remainingParts,
  roleOptions,
  type SavingPlan,
} from "./types";
import { OfficerRolesField } from "./fields/officer-roles-field";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

const localPhone = z.string().trim().regex(/^[79]\d{8}$/, translateKey(en.equb.members.enterAValidEthiopianPhoneNumber));
const optionalLocalPhone = z.union([z.literal(""), localPhone]);

export const personProfileShape = {
  name: z.string().trim().min(2, translateKey(en.equb.members.enterTheMembersFullName)).max(200),
  phone: localPhone,
  alternatePhone: optionalLocalPhone,
  email: z.string().trim().max(254).refine(
    (value) => !value || z.string().email().safeParse(value).success,
    translateKey(en.common.invalidEmailAddress),
  ),
  identityType: z.string(),
  identityValue: z.string().trim().max(200),
};

export const profileShape = {
  ...personProfileShape,
  role: z.string().min(1),
};

/** The identifier type and its value go together, or neither is given. */
export function checkIdentity(
  values: { identityType: string; identityValue: string },
  context: z.RefinementCtx,
) {
  if (Boolean(values.identityType) !== Boolean(values.identityValue.trim())) {
    context.addIssue({
      code: "custom",
      path: ["identityValue"],
      message: translateKey(en.equb.members.giveBothTheIdentifierTypeAndItsValueOrNeither),
    });
  }
}

export function savingPlanSchema(mode: "add" | "edit") {
  return z.custom<SavingPlan>().superRefine((plan, context) => {
    const fail = (message: string) => context.addIssue({ code: "custom", message });
    if (!plan) return fail("Choose how this member saves.");
    if (plan.choice === "custom") {
      const count = Number(plan.count);
      if (!Number.isInteger(count) || count < 1 || count > 20) {
        return fail("Enter between 1 and 20 full savings.");
      }
    }
    if (plan.choice === "shared") {
      const holder = Number(plan.holderShare);
      if (!(holder > 0 && holder <= 1)) return fail("This member's share must be above 0 and at most 1.");
      if (plan.shareHolders.some((row) => row.name.trim().length < 2)) {
        return fail("Give each share holder a name (at least 2 characters).");
      }
      if (plan.shareHolders.some((row) => !(Number(row.share) > 0))) {
        return fail("Give each share holder a share above 0.");
      }
      if (remainingParts(plan) !== 0) return fail("The shares must add up to one full saving.");
    }
    if (mode === "add") {
      const needed = positionCountOf(plan);
      if (plan.positions.length !== needed) {
        return fail(needed === 1 ? "Choose a position for this member." : `Choose ${needed} positions for this member.`);
      }
    }
  });
}

type ProfileFieldValues = FieldValues & {
  name: string;
  phone: string;
  alternatePhone: string;
  email: string;
  identityType: string;
  identityValue: string;
};

/** Personal details used when registering a new person and editing their profile. */
export function personFields<T extends ProfileFieldValues>(
  tenantId: string,
  onIdentityUploadingChange: (uploading: boolean) => void,
): FieldConfig<T>[] {
  return [
    {
      name: "name" as FieldConfig<T>["name"],
      element: TextInput,
      props: { label: translateKey(en.equb.members.fullName), mode: textInputMode.OUTLINE, maxLength: 200, placeholder: translateKey(en.equb.members.dawitBekeleTadesse) },
    },
    {
      name: "phone" as FieldConfig<T>["name"],
      element: PhoneNumberInput,
      props: { label: translateKey(en.equb.members.phoneNumber), mode: textInputMode.OUTLINE },
    },
    {
      name: "alternatePhone" as FieldConfig<T>["name"],
      element: PhoneNumberInput,
      props: { label: translateKey(en.equb.members.additionalPhoneNumberOptional), mode: textInputMode.OUTLINE },
    },
    emailField<T>(),
    {
      name: "identityType" as FieldConfig<T>["name"],
      element: StaticSelect,
      props: { label: translateKey(en.equb.members.identifierTypeOptional), placeholder: translateKey(en.equb.members.none), options: identifierOptions },
    },
    {
      name: "identityValue" as FieldConfig<T>["name"],
      element: EvidenceUploadField,
      props: {
        tenantId,
        label: translateKey(en.equb.members.idPhotoOptional),
        hint: translateKey(en.equb.members.uploadAnIdPhotoOrDocument),
        showExistingValue: true,
        onUploadingChange: onIdentityUploadingChange,
      },
    },
  ];
}

export function emailField<T extends FieldValues & { email: string }>(): FieldConfig<T> {
  return {
    name: "email" as FieldConfig<T>["name"],
    element: TextInput,
    props: {
      label: translateKey(en.edir.emailOptional),
      placeholder: translateKey(en.common.emailAddressPlaceholder),
      mode: textInputMode.OUTLINE,
      keyboardType: "email-address",
      autoCapitalize: "none",
      maxLength: 254,
    },
  };
}

export function roleField<T extends ProfileFieldValues>({
  officerRoles,
  currentRole,
  disabled = false,
}: {
  officerRoles?: string[];
  currentRole?: string;
  disabled?: boolean;
} = {}): FieldConfig<T> {
  const allowedRoles = new Set(
    (officerRoles ?? ["CHAIRPERSON", "SECRETARY", "COLLECTOR"]).map((role) =>
      role.toUpperCase(),
    ),
  );
  const options = roleOptions.filter(
    (option) =>
      option.value === "Member" || allowedRoles.has(option.value.toUpperCase()),
  );
  if (currentRole && !options.some((option) => option.value === currentRole)) {
    options.push({ value: currentRole, label: currentRole });
  }

  return {
    name: "role" as FieldConfig<T>["name"],
    element: StaticSelect,
    props: {
      label: translateKey(en.equb.members.roleTenantRoleForThisMember),
      placeholder: translateKey(en.edir.eventsupport.selectARole),
      options,
      disabled,
      hint: disabled
        ? translateKey(en.equb.members.yourOwnRoleIsReadOnly)
        : undefined,
    },
  };
}

export function officerRolesField<T extends FieldValues & { roles: string[] }>({
  officerRoles,
  disabled = false,
  hideChairperson = false,
}: {
  officerRoles?: string[];
  disabled?: boolean;
  hideChairperson?: boolean;
} = {}): FieldConfig<T> {
  return {
    name: "roles" as FieldConfig<T>["name"],
    element: OfficerRolesField,
    props: { officerRoles, disabled, hideChairperson },
  };
}
