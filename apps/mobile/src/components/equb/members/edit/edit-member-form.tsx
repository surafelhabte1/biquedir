import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import Toast from "@/src/utils/toast";
import { useMemo, useState } from "react";
import { useTheme } from "react-native-paper";
import { z } from "zod";
import { SavingPlanField } from "../fields/saving-plan-field";
import {
  checkIdentity,
  officerRolesField,
  personFields,
  personProfileShape,
  savingPlanSchema,
} from "../member-form-schema";
import {
  updatePosition,
  updatePositionCount,
  updateProfile,
  updateShares,
} from "../members-data";
import {
  heldPositionCount,
  isShared,
  isSharedPosition,
  ownPositions,
  positionCountOf,
  savingPlanOf,
  toE164,
  type EqubParticipation,
  type MembersScope,
  type SavingPlan,
} from "../types";
import { isOfficerRole, officerRoleCodes } from "../../setup/types";
import { MemberStatusAction } from "./member-status-action";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import { BadgeCheck } from "lucide-react-native";
import {
  checkMemberPhoneAvailable,
  PhoneOtpDialog,
  SIMULATED_PHONE_OTP_CODE,
  usePhoneOtpVerification,
} from "@/src/components/common/phone-otp-verification";

type EditValues = {
  name: string;
  phone: string;
  alternatePhone: string;
  email: string;
  identityType: string;
  identityValue: string;
  roles: string[];
  saving: SavingPlan;
};

const schema = z
  .object({
    ...personProfileShape,
    roles: z.array(z.enum(officerRoleCodes)).max(officerRoleCodes.length)
      .refine(
        (roles) => new Set(roles).size === roles.length,
        translateKey(en.equb.setup.officerRolesMustBeUnique),
      ),
    saving: savingPlanSchema("edit"),
  })
  .superRefine(checkIdentity);

// PhoneNumberInput works in the nine local digits.
const localDigits = (phone?: string) =>
  (phone ?? "").replace(/\D/g, "").replace(/^251/, "").replace(/^0/, "");

function memberOfficerRoles(member: EqubParticipation) {
  const roles = member.roles?.length
    ? member.roles
    : member.role && member.role !== "Member"
      ? member.role.split(",").map((role) => role.trim())
      : [];
  return roles.map((role) => role.toUpperCase()).filter(isOfficerRole);
}

export function EditMemberForm({
  scope,
  member,
  capacity,
  holders,
  officerRoles,
  canEditSaving,
  canReactivate,
  onDone,
}: {
  scope: MembersScope;
  member: EqubParticipation;
  capacity: number;
  holders: Map<number, { name: string }>;
  officerRoles?: string[];
  /** Saving, shares and positions change only while the cycle is not finished. */
  canEditSaving: boolean;
  canReactivate: boolean;
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [identityUploading, setIdentityUploading] = useState(false);
  const [phoneDigits, setPhoneDigits] = useState(() =>
    localDigits(member.phone),
  );
  const phoneChanged =
    localDigits(member.phone) !== localDigits(phoneDigits);
  const phoneVerification = usePhoneOtpVerification(
    phoneDigits,
    () =>
      checkMemberPhoneAvailable({
        tenantId: scope.tenantId,
        product: "EQUB",
        workspaceId: scope.workspaceId,
        scopeId: scope.cycleId,
        memberId: member.cycleParticipationId,
        phone: toE164(phoneDigits),
      }),
  );
  const mine = useMemo(() => ownPositions(member), [member]);
  const participationId = member.cycleParticipationId;
  const memberRoles = memberOfficerRoles(member);

  const profileFields = personFields<EditValues>(
    scope.tenantId,
    setIdentityUploading,
  ).map((field) => {
    if (field.name !== "phone") return field;
    return {
      ...field,
      props: {
        ...field.props,
        disabled: phoneVerification.verified,
        right:
          phoneChanged && phoneVerification.verified
            ? () => <BadgeCheck size={20} color="#2E7D32" />
            : undefined,
        rightOnPress:
          phoneChanged && !phoneVerification.verified
            ? phoneVerification.open
            : undefined,
        rightActionLabel:
          phoneChanged && !phoneVerification.verified
            ? translateKey(en.common.sendOtp)
            : undefined,
      },
    };
  });
  const fields: FieldConfig<EditValues>[] = [
    ...profileFields,
    officerRolesField<EditValues>({
      officerRoles,
      disabled: member.roleEditable === false,
      hideChairperson: !memberRoles.includes("CHAIRPERSON"),
    }),
    {
      name: "saving",
      element: SavingPlanField,
      props: {
        mode: "edit",
        capacity,
        holders,
        ownPositions: mine,
        disabled: !canEditSaving,
      },
    },
  ];

  async function save(values: EditValues) {
    setSaving(true);
    try {
      const changedPhone =
        localDigits(member.phone) !== localDigits(values.phone);
      if (
        changedPhone &&
        (!phoneVerification.verified ||
          phoneDigits !== localDigits(values.phone))
      ) {
        Toast.show({
          type: "error",
          text1: translateKey(en.common.verifyPhoneBeforeContinue),
        });
        return;
      }
      const currentRoles = memberOfficerRoles(member);
      const rolesChanged =
        [...values.roles].sort().join(",") !== [...currentRoles].sort().join(",");
      const profile = {
        name: values.name.trim(),
        phone: toE164(values.phone),
        ...(changedPhone
          ? { phoneVerificationCode: SIMULATED_PHONE_OTP_CODE }
          : {}),
        alternatePhone: values.alternatePhone
          ? toE164(values.alternatePhone)
          : "",
        email: values.email.trim(),
        ...(rolesChanged ? { role: values.roles[0] ?? "Member" } : {}),
        identityType: values.identityType,
        identityValue: values.identityValue.trim(),
      };
      const profileChanged =
        profile.name !== (member.personName ?? "") ||
        profile.phone !==
          (member.phone ? toE164(localDigits(member.phone)) : "") ||
        profile.alternatePhone !==
          (member.alternatePhone
            ? toE164(localDigits(member.alternatePhone))
            : "") ||
        profile.email !== (member.email ?? "") ||
        rolesChanged ||
        profile.identityType !== (member.identityType ?? "") ||
        profile.identityValue !== (member.identityValue ?? "");
      if (profileChanged) {
        await updateProfile(scope, participationId, profile);
      }
      if (canEditSaving) {
        const plan = values.saving;
        const requestedPosition = plan.positions[0] ?? member.participationNo;
        if (requestedPosition !== member.participationNo) {
          await updatePosition(scope, participationId, requestedPosition);
        }
        if (isShared(plan)) {
          // The holder's share and every share holder are saved together.
          await updateShares(scope, participationId, {
            contributionFraction: Number(plan.holderShare || 1),
            shareHolders: plan.shareHolders.map((row) => ({
              name: row.name.trim(),
              contributionFraction: Number(row.share),
            })),
          });
        } else {
          if (isSharedPosition(member)) {
            // Leaving a shared position means taking it in full again.
            await updateShares(scope, participationId, {
              contributionFraction: 1,
              shareHolders: [],
            });
          }
          const count = positionCountOf(plan);
          if (count !== heldPositionCount(member)) {
            await updatePositionCount(scope, participationId, count);
          }
        }
      }
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.members.memberProfileUpdated),
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <FormWrapper<EditValues>
        headerTitle={member.personName ?? "Edit member"}
        defaultValues={{
          name: member.personName ?? "",
          phone: localDigits(member.phone),
          alternatePhone: localDigits(member.alternatePhone),
          email: member.email ?? "",
          identityType: member.identityType ?? "",
          identityValue: member.identityValue ?? "",
          roles: memberRoles,
          saving: savingPlanOf(member),
        }}
        schema={schema}
        fields={fields}
        buttonTitle={translateKey(en.equb.members.saveChanges)}
        loading={saving}
        disabled={
          saving ||
          identityUploading ||
          (phoneChanged && !phoneVerification.verified)
        }
        onSubmit={(values) => void save(values)}
        onValuesChange={(values) => setPhoneDigits(localDigits(values.phone))}
        onSuccess={() => {}}
        onError={() => {}}
        topElement={
          member.carriedOver ? (
            <Text
              style={{
                backgroundColor: colors.secondaryContainer,
                color: colors.onSecondaryContainer,
                borderRadius: 12,
                padding: 12,
              }}
            >
              {translateKey(en.equb.members.carriedOverFromPreviousCycle)}
            </Text>
          ) : undefined
        }
        headerRight={
          <MemberStatusAction
            scope={scope}
            member={member}
            canDeactivate={canEditSaving}
            canReactivate={canReactivate}
            disabled={saving || identityUploading}
            onDone={onDone}
          />
        }
      />
      <PhoneOtpDialog phone={phoneDigits} verification={phoneVerification} />
    </>
  );
}
