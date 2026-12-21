import { MemberPhoneLookupScreen } from "@/src/components/common/member-registration";
import { useState } from "react";
import { resolveMember } from "../members-data";
import { toE164, type MemberResolution, type MembersScope } from "../types";

// Step one of adding a member: one account per person is keyed on their
// phone number, so first find out what that number already is.
export function PhoneLookupForm({
  scope,
  initialPhone,
  onResolved,
  onPhoneSearched,
  onCreate,
}: {
  scope: MembersScope;
  initialPhone: string;
  onResolved: (resolution: MemberResolution) => void;
  onPhoneSearched: (phoneDigits: string) => void;
  onCreate: (phoneDigits: string) => void;
}) {
  const [checking, setChecking] = useState(false);

  async function lookup(phoneDigits: string) {
    onPhoneSearched(phoneDigits);
    setChecking(true);
    try {
      onResolved(await resolveMember(scope, toE164(phoneDigits)));
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setChecking(false);
    }
  }

  return (
    <MemberPhoneLookupScreen
      canSearch
      canCreate
      loading={checking}
      initialPhone={initialPhone}
      onSearch={(phoneDigits) => void lookup(phoneDigits)}
      onCreate={onCreate}
    />
  );
}
