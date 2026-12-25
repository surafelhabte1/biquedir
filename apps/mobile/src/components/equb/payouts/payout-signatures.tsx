import { Text } from "@/src/components/ui/text";
import type { PayoutSignatureSlot } from "../../../../../../packages/contracts/src/equb";
import { useEffect, useRef, useState } from "react";
import { OtpInput, type OtpInputRef } from "react-native-otp-entry";
import { StyleSheet, View } from "react-native";
import { CheckCircle2, Clock, UserX } from "lucide-react-native";
import { Banner, IconTile, Pill } from "@/src/components/ui/design-kit";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { payoutStatusLabel } from "./payout-card";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const roleLabels: Record<string, string> = {
  WINNER: "Winner",
  CHAIRPERSON: "Chairperson",
  SECRETARY: "Secretary",
  COLLECTOR: "Collector",
};

export function PayoutSignatures({
  signatures,
  finished,
  busy,
  codes,
  onSign,
}: {
  signatures: PayoutSignatureSlot[];
  finished: boolean;
  busy: boolean;
  codes?: Array<{ role: string; code: string; label: string }>;
  onSign: (role: string, code: string) => Promise<boolean>;
}) {
  const { colors } = useTheme();
  const [values, setValues] = useState<Record<string, string>>({});
  const fullySigned =
    signatures.length > 0 && signatures.every((slot) => slot.signed);
  return (
    <View style={{ gap: 8 }}>
      {!finished && !fullySigned ? (
        <Banner
          compact
          tone="warning"
          message={translateKey(
            en.equb.payouts.allAssignedRolesMustSignBeforeThePotCanBeHandedOver,
          )}
        />
      ) : null}
      {signatures.map((slot, index) => (
        <View
          key={slot.role}
          style={{
            borderBottomWidth:
              index === signatures.length - 1 ? 0 : StyleSheet.hairlineWidth,
            borderBottomColor: colors.outlineVariant,
            paddingVertical: 6,
            paddingHorizontal: 4,
            gap: 8,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <IconTile
              icon={slot.signed ? CheckCircle2 : slot.assigned ? Clock : UserX}
              tone={
                slot.signed ? "success" : slot.assigned ? "warning" : "neutral"
              }
              size={32}
            />
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Text
                disableTranslation
                style={{
                  color: colors.onSurface,
                  fontFamily: "PlusJakartaSansSemiBold",
                  fontSize: scale(12),
                }}
              >
                {roleLabels[slot.role] ?? payoutStatusLabel(slot.role)}
              </Text>
              <Text
                disableTranslation
                numberOfLines={2}
                style={{
                  color: colors.onSurfaceVariant,
                  fontSize: scale(10.5),
                }}
              >
                {slot.label ??
                  (slot.codeIssued
                    ? translateKey(en.equb.payouts.noOneHoldsThisRole)
                    : translateKey(en.equb.payouts.noSignatoryAssigned))}
              </Text>
            </View>
            <Pill
              tone={
                slot.signed ? "success" : slot.assigned ? "warning" : "neutral"
              }
              label={
                slot.signed
                  ? "Signed"
                  : slot.assigned
                    ? translateKey(en.equb.payouts.notSigned)
                    : "Unassigned"
              }
            />
          </View>
          {!slot.signed && slot.assigned && slot.codeIssued && !finished ? (
            <SignatureCodeInput
              value={values[slot.role] ?? ""}
              disabled={busy}
              onChange={(code) =>
                setValues((current) => ({ ...current, [slot.role]: code }))
              }
              onComplete={(code) => {
                // Signs as soon as the sixth digit is typed; a wrong code is
                // cleared so it can be entered again.
                void onSign(slot.role, code).then(() =>
                  setValues((current) => ({ ...current, [slot.role]: "" })),
                );
              }}
            />
          ) : null}
        </View>
      ))}
      {codes?.length ? (
        <View
          style={{
            gap: 2,
            padding: 10,
            borderRadius: 12,
            backgroundColor: colors.surfaceVariant,
          }}
        >
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}
          >
            {translateKey(
              en.equb.payouts.codesAreShownHereUntilMessagingIsConfigured,
            )}
          </Text>
          {codes.map((entry) => (
            <Text
              key={entry.role}
              disableTranslation
              style={{ color: colors.onSurface, fontSize: scale(11) }}
            >
              {roleLabels[entry.role] ?? entry.role}: {entry.code}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// Six boxed digits; follows `value` when it changes from outside
// (cleared after each signing attempt).
function SignatureCodeInput({
  value,
  disabled,
  onChange,
  onComplete,
}: {
  value: string;
  disabled?: boolean;
  onChange: (code: string) => void;
  onComplete: (code: string) => void;
}) {
  const { colors } = useTheme();
  const ref = useRef<OtpInputRef>(null);
  const typed = useRef(value);
  useEffect(() => {
    if (value === typed.current) return;
    typed.current = value;
    if (value) ref.current?.setValue(value);
    else ref.current?.clear();
  }, [value]);
  return (
    <OtpInput
      ref={ref}
      numberOfDigits={6}
      type="numeric"
      blurOnFilled
      disabled={disabled}
      onTextChange={(text) => {
        const code = text.replace(/\D/g, "").slice(0, 6);
        // Ignore the echo of a value set from outside.
        if (code === typed.current) return;
        typed.current = code;
        onChange(code);
        if (code.length === 6) onComplete(code);
      }}
      theme={{
        containerStyle: { gap: 6 },
        pinCodeContainerStyle: {
          flex: 1,
          width: undefined,
          height: 38,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: colors.outline,
          backgroundColor: colors.surface,
        },
        focusedPinCodeContainerStyle: { borderColor: colors.primary },
        pinCodeTextStyle: {
          color: colors.onSurface,
          fontSize: scale(14),
          fontFamily: "PlusJakartaSansBold",
        },
        focusStickStyle: { backgroundColor: colors.primary, height: 18 },
      }}
    />
  );
}
