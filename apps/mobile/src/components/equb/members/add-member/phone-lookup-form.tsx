import { FormWrapper, type FieldConfig } from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { PhoneNumberInput, textInputMode } from "@/src/components/ui/text-inputs";
import { useState } from "react";
import { useTheme } from "react-native-paper";
import { z } from "zod";
import { resolveMember } from "../members-data";
import { toE164, type MemberResolution, type MembersScope } from "../types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type LookupValues = { phone: string };

const schema = z.object({
  phone: z.string().trim().regex(/^[79]\d{8}$/, translateKey(en.equb.members.enterAValidEthiopianPhoneNumber)),
});

const fields: FieldConfig<LookupValues>[] = [
  {
    name: "phone",
    element: PhoneNumberInput,
    props: { label: translateKey(en.equb.members.phoneNumber), mode: textInputMode.OUTLINE },
  },
];

// Step one of adding a member: one account per person is keyed on their
// phone number, so first find out what that number already is.
export function PhoneLookupForm({
  scope,
  onResolved,
}: {
  scope: MembersScope;
  onResolved: (resolution: MemberResolution) => void;
}) {
  const { colors } = useTheme();
  const [checking, setChecking] = useState(false);

  async function lookup(values: LookupValues) {
    setChecking(true);
    try {
      onResolved(await resolveMember(scope, toE164(values.phone)));
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setChecking(false);
    }
  }

  return (
    <FormWrapper<LookupValues>
      headerTitle={translateKey(en.members.addMember)}
      defaultValues={{ phone: "" }}
      schema={schema}
      fields={fields}
      buttonTitle={checking ? "Checking..." : "Next"}
      submitButtonPosition="footer"
      loading={checking}
      disabled={checking}
      onSubmit={(values) => void lookup(values)}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <Text
          className="rounded-xl p-3 text-sm"
          style={{ backgroundColor: colors.surfaceVariant, color: colors.onSurfaceVariant }}
        >
          {translateKey(
            en.equb.members.startWithTheMembersPhoneNumberIfTheyAlreadyHaveAnAccountItIsLinkedSoTheyKeepOneProfileAcrossOrganizations,
          )}
        </Text>
      }
    />
  );
}
