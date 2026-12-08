import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import type { PayoutSignatureSlot } from "../../../../../../packages/contracts/src/equb";
import { useEffect, useState } from "react";
import { View } from "react-native";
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
  onRequestCodes,
  onSign,
}: {
  signatures: PayoutSignatureSlot[];
  finished: boolean;
  busy: boolean;
  codes?: Array<{ role: string; code: string; label: string }>;
  onRequestCodes: () => void;
  onSign: (role: string, code: string) => Promise<boolean>;
}) {
  const { colors } = useTheme();
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!codes?.length) return;
    setValues((current) => {
      const next = { ...current };
      for (const { role, code } of codes) next[role] = code;
      return next;
    });
  }, [codes]);
  const fullySigned =
    signatures.length > 0 && signatures.every((slot) => slot.signed);
  return (
    <View style={{ gap: 12 }}>
      {!finished && !fullySigned ? (
        <Text disableTranslation style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
          {translateKey(en.equb.payouts.allAssignedRolesMustSignBeforeThePotCanBeHandedOver)}
        </Text>
      ) : null}
      {signatures.map((slot) => (
        <View
          key={slot.role}
          style={{
            borderBottomWidth: 1,
            borderBottomColor: colors.outlineVariant,
            paddingBottom: 10,
            gap: 4,
          }}
        >
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <Text disableTranslation style={{ color: colors.onSurface, fontFamily: "PlusJakartaSansSemiBold", fontSize: scale(12) }}>
              {roleLabels[slot.role] ?? payoutStatusLabel(slot.role)}
            </Text>
            <Text disableTranslation style={{ color: slot.signed ? colors.primary : colors.onSurfaceVariant, fontSize: scale(10) }}>
              {slot.signed ? "Signed" : slot.assigned ? translateKey(
                en.equb.payouts.notSigned,
              ) : "Unassigned"}
            </Text>
          </View>
          <Text disableTranslation style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
            {slot.label ?? (slot.codeIssued ? translateKey(
              en.equb.payouts.noOneHoldsThisRole,
            ) : translateKey(
              en.equb.payouts.noSignatoryAssigned,
            ))}
          </Text>
          {!slot.signed && slot.assigned && slot.codeIssued && !finished ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <TextInput
                  label={translateKey(en.equb.payouts.sixDigitCode)}
                  mode={textInputMode.OUTLINE}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={values[slot.role] ?? ""}
                  onChangeText={(code) =>
                    setValues((current) => ({ ...current, [slot.role]: code.replace(/\D/g, "") }))
                  }
                />
              </View>
              <Button
                title={translateKey(en.equb.payouts.sign, "equb.payouts.sign")}
                onPress={() => {
                  void onSign(slot.role, values[slot.role] ?? "")
                    .then((signed) => {
                      if (signed) {
                        setValues((current) => ({
                          ...current,
                          [slot.role]: "",
                        }));
                      }
                    });
                }}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
                disabled={busy || (values[slot.role] ?? "").length !== 6}
                style={{ width: 96, marginBottom: 0 }}
                contentStyle={{ height: 44 }}
              />
            </View>
          ) : null}
        </View>
      ))}
      {!finished && !fullySigned ? (
        <Button
          title={codes ? "Reissue codes" : "Request codes"}
          onPress={onRequestCodes}
          mode={buttonMode.OUTLINE}
          tranparent
          textColor={colors.primary}
          disabled={busy}
          style={{ marginBottom: 0 }}
        />
      ) : null}
      {codes?.length ? (
        <View style={{ gap: 4, padding: 10, borderRadius: 8, backgroundColor: colors.surfaceVariant }}>
          <Text disableTranslation style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
            {translateKey(en.equb.payouts.codesAreShownHereUntilMessagingIsConfigured)}
          </Text>
          {codes.map((entry) => (
            <Text key={entry.role} disableTranslation style={{ color: colors.onSurface, fontSize: scale(11) }}>
              {roleLabels[entry.role] ?? entry.role}: {entry.code}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}
