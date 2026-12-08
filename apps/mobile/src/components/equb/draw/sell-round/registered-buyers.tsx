import { StaticSelect } from "@/src/components/common/static-select";
import { SettingsCard } from "@/src/components/edir/amount-settings/settings-card";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { blockedReasons, holders, type BuyRequest, type EligiblePosition } from "../types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const shortDate = (value: string) =>
  new Date(value).toLocaleDateString("en-ET", { month: "short", day: "numeric" });

export function RegisteredBuyers({
  registered,
  canRegister,
  loading,
  onRegister,
}: {
  registered: { request: BuyRequest; position?: EligiblePosition }[];
  canRegister: EligiblePosition[];
  loading: boolean;
  onRegister: (position: EligiblePosition) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [selected, setSelected] = useState("");
  const [registering, setRegistering] = useState(false);
  const position = canRegister.find((p) => String(p.positionNumber) === selected);

  async function register() {
    if (!position) return;
    setRegistering(true);
    try {
      await onRegister(position);
      setSelected("");
    } finally {
      setRegistering(false);
    }
  }

  return (
    <SettingsCard
      title={translateKey(en.equb.draw.registeredBuyers)}
      description={translateKey(en.equb.draw.membersWhoAskedToBuyThisRoundInTheOrderTheyRegistered)}
    >
      {loading ? (
        <Text disableTranslation style={[styles.muted, { color: colors.onSurfaceVariant }]}>
          {translateKey(en.equb.draw.loading)}
        </Text>
      ) : registered.length === 0 ? (
        <Text disableTranslation style={[styles.muted, { color: colors.onSurfaceVariant }]}>
          {translateKey(en.equb.draw.noneYet)}
        </Text>
      ) : (
        registered.map(({ request, position: standing }, i) => (
          <View key={request.buyRequestId} style={[styles.row, { borderTopColor: colors.outlineVariant }]}>
            <Text disableTranslation style={[styles.order, { color: colors.primary }]}>
              {i + 1}
            </Text>
            <Text disableTranslation style={[styles.name, { color: colors.onSurface }]} numberOfLines={2}>
              #{request.requesterPosition} · {standing ? holders(standing) : request.requesterName}
            </Text>
            <Text
              disableTranslation
              style={[
                styles.muted,
                { color: standing && !standing.isEligible ? colors.error : colors.onSurfaceVariant },
              ]}
            >
              {standing && !standing.isEligible
                ? (blockedReasons[standing.reason ?? ""] ?? translateKey(en.equb.draw.notEligible))
                : shortDate(request.registeredAt)}
            </Text>
          </View>
        ))
      )}
      <View style={styles.register}>
        <View style={{ flex: 1 }}>
          <StaticSelect
            label={translateKey(en.equb.draw.registerABuyer)}
            placeholder={translateKey(en.equb.members.selectAPosition)}
            options={canRegister.map((p) => ({
              value: String(p.positionNumber),
              label: `#${p.positionNumber} · ${holders(p)}`,
            }))}
            value={selected || undefined}
            onChangeText={setSelected}
          />
        </View>
        <Button
          title={translateKey(en.equb.draw.add, "equb.draw.add")}
          onPress={() => void register()}
          loading={registering}
          disabled={!position || registering || loading}
          mode={buttonMode.OUTLINE}
          tranparent
          textColor={colors.primary}
        />
      </View>
    </SettingsCard>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  order: {
    width: 20,
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
  name: {
    flex: 1,
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  muted: { fontSize: scale(11) },
  register: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
});
