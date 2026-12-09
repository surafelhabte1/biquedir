import { StaticSelect } from "@/src/components/common/static-select";
import { SettingsCard } from "@/src/components/edir/amount-settings/settings-card";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { holders, type BuyRequest, type EligiblePosition } from "../types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const monthNames = {
  en: en.equb.draw.ethiopianMonthNames,
  am: [
    "መስከረም",
    "ጥቅምት",
    "ኅዳር",
    "ታኅሣሥ",
    "ጥር",
    "የካቲት",
    "መጋቢት",
    "ሚያዝያ",
    "ግንቦት",
    "ሰኔ",
    "ሐምሌ",
    "ነሐሴ",
    "ጳጉሜ",
  ],
} as const;

const blockedReasonTranslations: Record<string, string> = {
  UNPAID: translateKey(en.equb.draw.notPaid),
  NOT_BILLED: translateKey(en.equb.draw.noSavingRecord),
  ALREADY_WON: translateKey(en.equb.draw.alreadyWon),
  SHARES_INCOMPLETE: translateKey(en.equb.draw.sharesIncomplete),
};

const ethiopianDateFormatter = new Intl.DateTimeFormat("en-u-ca-ethiopic", {
  timeZone: "Africa/Addis_Ababa",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function shortDate(value: string, language: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "-";
  const parts = ethiopianDateFormatter.formatToParts(date);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = parts.find((part) => part.type === "day")?.value;
  const locale = language.split("-")[0] === "am" ? "am" : "en";
  return `${monthNames[locale][month - 1] ?? month} ${day ?? ""}`.trim();
}

type RegisteredBuyer = {
  request: BuyRequest;
  position?: EligiblePosition;
};

function RegisteredBuyerRows({
  registered,
}: {
  registered: RegisteredBuyer[];
}) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();

  return (
    <>
      {registered.map(({ request, position: standing }, i) => (
        <View
          key={request.buyRequestId}
          style={[styles.row, { borderTopColor: colors.outlineVariant }]}
        >
          <Text
            disableTranslation
            style={[styles.order, { color: colors.primary }]}
          >
            {i + 1}
          </Text>
          <Text
            disableTranslation
            style={[styles.name, { color: colors.onSurface }]}
            numberOfLines={2}
          >
            #{request.requesterPosition} ·{" "}
            {standing ? holders(standing) : request.requesterName}
          </Text>
          <Text
            disableTranslation
            style={[
              styles.muted,
              {
                color:
                  standing && !standing.isEligible
                    ? colors.error
                    : colors.onSurfaceVariant,
              },
            ]}
          >
            {standing && !standing.isEligible
              ? i18n.t(
                  blockedReasonTranslations[standing.reason ?? ""] ??
                    translateKey(en.equb.draw.notEligible),
                )
              : shortDate(
                  request.registeredAt,
                  i18n.resolvedLanguage ?? i18n.language,
                )}
          </Text>
        </View>
      ))}
    </>
  );
}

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
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const [selected, setSelected] = useState("");
  const [registering, setRegistering] = useState(false);
  const position = canRegister.find(
    (p) => String(p.positionNumber) === selected,
  );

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
      description={translateKey(
        en.equb.draw.membersWhoAskedToBuyThisRoundInTheOrderTheyRegistered,
      )}
    >
      {loading ? (
        <Text
          disableTranslation
          style={[styles.muted, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(en.equb.draw.loading)}
        </Text>
      ) : registered.length === 0 ? (
        <Text
          disableTranslation
          style={[styles.muted, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(en.equb.draw.noneYet)}
        </Text>
      ) : (
        <RegisteredBuyerRows registered={registered.slice(0, 3)} />
      )}
      {registered.length > 3 ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={translateKey(
            en.equb.draw.viewAllRegisteredBuyers,
          )}
          onPress={() =>
            openBottomSheet({
              title: translateKey(en.equb.draw.registeredBuyers),
              content: <RegisteredBuyerRows registered={registered} />,
              snapPoints: "auto",
              showCloseIcon: true,
              containerStyle: {
                body: { padding: 16 },
                header: { paddingHorizontal: 5 },
              },
            })
          }
          style={styles.viewAll}
        >
          <Text style={[styles.viewAllText, { color: colors.primary }]}>
            {translateKey(en.equb.draw.viewAllRegisteredBuyers)}
          </Text>
        </TouchableOpacity>
      ) : null}
      <View style={styles.register}>
        <StaticSelect
          label={translateKey(en.equb.draw.registerABuyer)}
          placeholder={translateKey(en.equb.members.selectAPosition)}
          options={[
            ...(selected
              ? [
                  {
                    value: "",
                    label: translateKey(en.common.clearSelection),
                  },
                ]
              : []),
            ...canRegister.map((p) => ({
              value: String(p.positionNumber),
              label: `#${p.positionNumber} · ${holders(p)}`,
            })),
          ]}
          value={selected || undefined}
          onChangeText={setSelected}
          menuSearch={{
            placeholder: translateKey(en.common.search),
            filterKey: "title",
            emptyText: translateKey(en.common.noResultsFound),
          }}
        />
        <View style={styles.addButton}>
          <Button
            title={translateKey(en.equb.draw.add, "equb.draw.add")}
            onPress={() => void register()}
            loading={registering}
            disabled={!position || registering || loading}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
            style={{ marginBottom: 0 }}
          />
        </View>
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
  viewAll: { alignSelf: "flex-end", paddingVertical: 4 },
  viewAllText: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  register: {
    gap: 8,
  },
  addButton: { width: "100%" },
});
