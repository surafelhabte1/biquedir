import { FormWrapper, type FieldConfig } from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { PhoneNumberInput, textInputMode } from "@/src/components/ui/text-inputs";
import { useState } from "react";
import { useTheme } from "react-native-paper";
import { z } from "zod";
import { resolveMember } from "../members-data";
import { toE164, type MemberResolution, type MembersScope } from "../types";

type LookupValues = { phone: string };

const schema = z.object({
  phone: z.string().trim().regex(/^[79]\d{8}$/, "Enter a valid Ethiopian phone number."),
});

const fields: FieldConfig<LookupValues>[] = [
  {
    name: "phone",
    element: PhoneNumberInput,
    props: { label: "Phone number", mode: textInputMode.OUTLINE },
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
      headerTitle="Add member"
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
          disableTranslation
          className="rounded-xl p-3 text-sm"
          style={{ backgroundColor: colors.surfaceVariant, color: colors.onSurfaceVariant }}
        >
          Start with the member's phone number. If they already have an account, it is linked so
          they keep one profile across organizations.
        </Text>
      }
    />
  );
}
