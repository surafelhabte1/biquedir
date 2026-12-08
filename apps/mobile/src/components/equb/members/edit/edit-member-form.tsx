import { FormWrapper, type FieldConfig } from "@/src/components/forms/form-wrapper";
import Toast from "@/src/utils/toast";
import { useMemo, useState } from "react";
import { z } from "zod";
import { SavingPlanField } from "../fields/saving-plan-field";
import { checkIdentity, personFields, profileShape, roleField, savingPlanSchema } from "../member-form-schema";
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
import { MemberStatusAction } from "./member-status-action";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type EditValues = {
  name: string;
  phone: string;
  alternatePhone: string;
  identityType: string;
  identityValue: string;
  role: string;
  saving: SavingPlan;
};

const schema = z.object({ ...profileShape, saving: savingPlanSchema("edit") }).superRefine(checkIdentity);

// PhoneNumberInput works in the nine local digits.
const localDigits = (phone?: string) =>
  (phone ?? "").replace(/\D/g, "").replace(/^251/, "").replace(/^0/, "");

export function EditMemberForm({
  scope,
  member,
  capacity,
  holders,
  canEditSaving,
  canReactivate,
  onDone,
}: {
  scope: MembersScope;
  member: EqubParticipation;
  capacity: number;
  holders: Map<number, { name: string }>;
  /** Saving, shares and positions change only while the cycle is not finished. */
  canEditSaving: boolean;
  canReactivate: boolean;
  onDone: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const mine = useMemo(() => ownPositions(member), [member]);
  const participationId = member.cycleParticipationId;

  const fields: FieldConfig<EditValues>[] = [
    ...personFields<EditValues>(),
    roleField<EditValues>(),
    {
      name: "saving",
      element: SavingPlanField,
      props: { mode: "edit", capacity, holders, ownPositions: mine, disabled: !canEditSaving },
    },
  ];

  async function save(values: EditValues) {
    setSaving(true);
    try {
      await updateProfile(scope, participationId, {
        name: values.name.trim(),
        phone: toE164(values.phone),
        alternatePhone: values.alternatePhone ? toE164(values.alternatePhone) : "",
        role: values.role,
        identityType: values.identityType,
        identityValue: values.identityValue.trim(),
      });
      if (canEditSaving) {
        const plan = values.saving;
        const wanted = plan.positions[0];
        if (wanted && !mine.includes(wanted)) {
          await updatePosition(scope, participationId, wanted);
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
            await updateShares(scope, participationId, { contributionFraction: 1, shareHolders: [] });
          }
          const count = positionCountOf(plan);
          if (count !== heldPositionCount(member)) {
            await updatePositionCount(scope, participationId, count);
          }
        }
      }
      Toast.show({ type: "success", text1: translateKey(en.equb.members.memberProfileUpdated) });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<EditValues>
      headerTitle={member.personName ?? "Edit member"}
      defaultValues={{
        name: member.personName ?? "",
        phone: localDigits(member.phone),
        alternatePhone: localDigits(member.alternatePhone),
        identityType: member.identityType ?? "",
        identityValue: member.identityValue ?? "",
        role: member.role ?? "Member",
        saving: savingPlanOf(member),
      }}
      schema={schema}
      fields={fields}
      buttonTitle={translateKey(en.equb.members.saveChanges)}
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      bottomElement={
        <MemberStatusAction
          scope={scope}
          member={member}
          canDeactivate={canEditSaving}
          canReactivate={canReactivate}
          onDone={onDone}
        />
      }
    />
  );
}
