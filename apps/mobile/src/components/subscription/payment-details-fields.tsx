import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import { StaticSelect } from "@/src/components/common/static-select";
import { TextArea, TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { evidenceHint } from "@/src/components/edir/contributions/types";
import type { PaymentDetails } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const paymentOptions = [
  {
    value: "CASH",
    label: translateKey(en.edir.contributions.cash),
  },
  {
    value: "MOBILE_TRANSFER",
    label: translateKey(en.edir.contributions.mobileTransfer),
  },
  {
    value: "BRANCH_TRANSFER",
    label: translateKey(en.edir.contributions.branchTransfer),
  },
];

export function PaymentDetailsFields({
  tenantId,
  value,
  onChange,
  disabled,
  uploading,
  onUploadingChange,
  bottomSheetInput = false,
}: {
  tenantId: string;
  value: PaymentDetails;
  onChange: (value: PaymentDetails) => void;
  disabled?: boolean;
  uploading?: boolean;
  onUploadingChange: (uploading: boolean) => void;
  bottomSheetInput?: boolean;
}) {
  const update = (patch: Partial<PaymentDetails>) =>
    onChange({ ...value, ...patch });

  return (
    <>
      <StaticSelect
        label={translateKey(en.subscription.paymentMethod)}
        placeholder={translateKey(en.subscription.paymentMethod)}
        options={paymentOptions}
        value={value.paymentMethod}
        disabled={disabled || uploading}
        onChangeText={(paymentMethod) =>
          update({
            paymentMethod: paymentMethod as PaymentDetails["paymentMethod"],
            evidenceFileId: "",
          })
        }
      />
      <TextInput
        label={translateKey(en.subscription.paymentDate)}
        placeholder={translateKey(en.subscription.paymentDateFormat)}
        value={value.paymentDate}
        onChangeText={(paymentDate) => update({ paymentDate })}
        disabled={disabled || uploading}
        bottomSheetInput={bottomSheetInput}
        mode={textInputMode.OUTLINE}
        autoCapitalize="none"
        accessibilityLabel={translateKey(en.subscription.paymentDate)}
      />
      {value.paymentMethod !== "CASH" ? (
        <>
          <TextInput
            label={translateKey(en.subscription.transactionId)}
            value={value.paymentReference}
            onChangeText={(paymentReference) => update({ paymentReference })}
            disabled={disabled || uploading}
            bottomSheetInput={bottomSheetInput}
            maxLength={200}
            mode={textInputMode.OUTLINE}
          />
          <EvidenceUploadField
            tenantId={tenantId}
            hint={evidenceHint(value.paymentMethod)}
            value={value.evidenceFileId}
            onChangeText={(evidenceFileId) => update({ evidenceFileId })}
            onUploadingChange={onUploadingChange}
          />
        </>
      ) : null}
      <TextArea
        label={translateKey(en.subscription.note)}
        value={value.note}
        onChangeText={(note) => update({ note })}
        disabled={disabled || uploading}
        bottomSheetInput={bottomSheetInput}
        maxLength={500}
        mode={textInputMode.OUTLINE}
      />
    </>
  );
}
