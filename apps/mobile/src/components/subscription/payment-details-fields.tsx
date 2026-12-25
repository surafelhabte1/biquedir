import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import { Text } from "@/src/components/ui/text";
import { evidenceHint } from "@/src/components/edir/contributions/types";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { BoxDate, BoxInput, FormField } from "../equb/setup/setup-ui";
import type { PaymentDetails } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

const paymentOptions = [
  {
    value: "MOBILE_TRANSFER",
    label: translateKey(en.edir.contributions.mobileTransfer),
  },
  {
    value: "CASH",
    label: translateKey(en.edir.contributions.cash),
  },
  {
    value: "BRANCH_TRANSFER",
    label: translateKey(en.edir.contributions.branchTransfer),
  },
] as const;

/** Three-way segmented control for the payment method. */
function PaymentMethodSegments({
  value,
  disabled,
  onChange,
}: {
  value: PaymentDetails["paymentMethod"];
  disabled?: boolean;
  onChange: (value: PaymentDetails["paymentMethod"]) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      style={[styles.segment, { backgroundColor: colors.surfaceVariant }]}
    >
      {paymentOptions.map((option) => {
        const active = option.value === value;
        const color = active ? colors.onPrimary : colors.onSurfaceVariant;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: active, disabled }}
            disabled={disabled}
            onPress={() => onChange(option.value)}
            style={[
              styles.segmentItem,
              active && { backgroundColor: colors.primary },
              disabled && { opacity: 0.6 },
            ]}
          >
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.segmentText, { color }]}
            >
              {i18n.t(option.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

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
  const locked = disabled || uploading;
  const transfer = value.paymentMethod !== "CASH";
  const dateLabel = i18n.t(translateKey(en.subscription.paymentDate));

  return (
    <View style={styles.fields}>
      <FormField label={i18n.t(translateKey(en.subscription.paymentMethod))}>
        <PaymentMethodSegments
          value={value.paymentMethod}
          disabled={locked}
          onChange={(paymentMethod) =>
            update({ paymentMethod, evidenceFileId: "" })
          }
        />
      </FormField>

      <View style={styles.row}>
        <FormField label={dateLabel}>
          <BoxDate
            label={dateLabel}
            value={value.paymentDate}
            onChange={(paymentDate) => update({ paymentDate })}
          />
        </FormField>
        {transfer ? (
          <FormField
            label={i18n.t(translateKey(en.subscription.transactionId))}
          >
            <BoxInput
              inSheet={bottomSheetInput}
              value={value.paymentReference}
              onChangeText={(paymentReference) => update({ paymentReference })}
              placeholder="TXN-…"
              maxLength={200}
              editable={!locked}
            />
          </FormField>
        ) : null}
      </View>

      {transfer ? (
        <EvidenceUploadField
          tenantId={tenantId}
          hint={evidenceHint(value.paymentMethod)}
          value={value.evidenceFileId}
          onChangeText={(evidenceFileId) => update({ evidenceFileId })}
          onUploadingChange={onUploadingChange}
        />
      ) : null}

      <FormField label={i18n.t(translateKey(en.subscription.note))}>
        <BoxInput
          inSheet={bottomSheetInput}
          multiline
          value={value.note}
          onChangeText={(note) => update({ note })}
          placeholder={i18n.t(translateKey(en.common.optional))}
          maxLength={500}
          editable={!locked}
        />
      </FormField>
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 12 },
  row: { flexDirection: "row", gap: 10 },
  segment: { flexDirection: "row", borderRadius: 12, padding: 3, gap: 3 },
  segmentItem: {
    flex: 1,
    minWidth: 0,
    height: 38,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 4,
  },
  segmentText: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
});
