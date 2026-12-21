import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import type { FieldConfig } from "@/src/components/forms/form-wrapper";
import {
  PhoneNumberInput,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { StaticSelect } from "@/src/components/common/static-select";
import * as EdirValidation from "../../../../../packages/validation/src/edir/index";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export type PersonFormValues = {
  givenName: string;
  fatherName: string;
  grandfatherName: string;
  phone: string;
  alternatePhone: string;
  email: string;
  identityType: string;
  identityValue: string;
};

export function personFields<T extends PersonFormValues>(
  tenantId: string,
  onIdentityUploadingChange: (uploading: boolean) => void,
  showExistingValue = false,
  confirmIdentityRemoval = false,
): FieldConfig<T>[] {
  return [
    {
      name: "givenName" as FieldConfig<T>["name"],
      element: TextInput,
      props: {
        label: translateKey(en.edir.givenName),
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
    },
    {
      name: "fatherName" as FieldConfig<T>["name"],
      element: TextInput,
      props: {
        label: translateKey(en.edir.fatherName),
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
    },
    {
      name: "grandfatherName" as FieldConfig<T>["name"],
      element: TextInput,
      props: {
        label: translateKey(en.edir.grandfatherName),
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
    },
    {
      name: "phone" as FieldConfig<T>["name"],
      element: PhoneNumberInput,
      props: {
        label: translateKey(en.equb.members.phoneNumber),
        mode: textInputMode.OUTLINE,
        maxLength: 9,
        keyboardType: "phone-pad",
      },
    },
    {
      name: "alternatePhone" as FieldConfig<T>["name"],
      element: PhoneNumberInput,
      props: {
        label: translateKey(en.equb.members.additionalPhoneNumberOptional),
        mode: textInputMode.OUTLINE,
        maxLength: 9,
        keyboardType: "phone-pad",
      },
    },
    {
      name: "email" as FieldConfig<T>["name"],
      element: TextInput,
      props: {
        label: translateKey(en.edir.emailOptional),
        placeholder: translateKey(en.common.emailAddressPlaceholder),
        mode: textInputMode.OUTLINE,
        maxLength: 254,
        keyboardType: "email-address",
        autoCapitalize: "none",
      },
    },
    {
      name: "identityType" as FieldConfig<T>["name"],
      element: StaticSelect,
      props: {
        label: translateKey(en.equb.members.identifierTypeOptional),
        placeholder: translateKey(en.equb.members.none),
        options: [
          { value: "", label: translateKey(en.equb.members.none) },
          ...EdirValidation.MemberIdentifierTypeSchema.options.map((value) => ({
            value,
            label: value,
          })),
        ],
      },
    },
    {
      name: "identityValue" as FieldConfig<T>["name"],
      element: EvidenceUploadField,
      props: {
        tenantId,
        label: translateKey(en.equb.members.idPhotoOptional),
        hint: translateKey(en.equb.members.uploadAnIdPhotoOrDocument),
        showExistingValue,
        confirmRemoval: confirmIdentityRemoval,
        onUploadingChange: onIdentityUploadingChange,
      },
    },
  ];
}
