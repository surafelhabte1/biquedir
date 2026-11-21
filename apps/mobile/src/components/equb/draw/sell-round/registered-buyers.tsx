import { StaticSelect } from "@/src/components/common/static-select";
import { SettingsCard } from "@/src/components/edir/amount-settings/settings-card";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { blockedReasons, holders, type BuyRequest, type EligiblePosition } from "../types";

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
      title="Registered buyers"
      description="Members who asked to buy this round, in the order they registered."
    >
      {loading ? (
        <Text disableTranslation style={[styles.muted, { color: colors.onSurfaceVariant }]}>
          Loading…
        </Text>
      ) : registered.length === 0 ? (
        <Text disableTranslation style={[styles.muted, { color: colors.onSurfaceVariant }]}>
          None yet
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
                ? (blockedReasons[standing.reason ?? ""] ?? "not eligible")
                : shortDate(request.registeredAt)}
            </Text>
          </View>
        ))
      )}
      <View style={styles.register}>
        <View style={{ flex: 1 }}>
          <StaticSelect
            label="Register a buyer"
            placeholder="Select a position"
            options={canRegister.map((p) => ({
              value: String(p.positionNumber),
              label: `#${p.positionNumber} · ${holders(p)}`,
            }))}
            value={selected || undefined}
            onChangeText={setSelected}
          />
        </View>
        <Button
          title="Add"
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
