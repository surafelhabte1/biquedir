import { openMemberSelectionSheet } from "@/src/components/edir/contributions/penalty-member-selection-screen";
import { Pill, type Tone } from "@/src/components/ui/design-kit";
import appI18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useTranslation } from "react-i18next";
import { Check, UserPlus, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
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

const blockedReasonTones: Record<string, Tone> = {
  UNPAID: "warning",
  NOT_BILLED: "warning",
  ALREADY_WON: "danger",
  SHARES_INCOMPLETE: "warning",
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
  selectedPosition,
}: {
  registered: RegisteredBuyer[];
  selectedPosition?: number;
}) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();

  return (
    <>
      {registered.map(({ request, position: standing }, i) => {
        const selected = selectedPosition === request.requesterPosition;
        return (
          <View
            key={request.buyRequestId}
            style={[styles.row, { borderTopColor: colors.outlineVariant }]}
          >
            <View
              style={[
                styles.orderBadge,
                {
                  backgroundColor: selected
                    ? colors.primary
                    : colors.primaryContainer,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  styles.order,
                  { color: selected ? colors.onPrimary : colors.primary },
                ]}
              >
                {i + 1}
              </Text>
            </View>
            <View style={styles.rowText}>
              <Text
                disableTranslation
                style={[styles.name, { color: colors.onSurface }]}
                numberOfLines={2}
              >
                {standing ? holders(standing) : request.requesterName} · #
                {request.requesterPosition}
              </Text>
              <Text
                disableTranslation
                style={[styles.muted, { color: colors.onSurfaceVariant }]}
              >
                {i18n.t(translateKey(en.equb.draw.registeredOn), {
                  date: shortDate(
                    request.registeredAt,
                    i18n.resolvedLanguage ?? i18n.language,
                  ),
                })}
              </Text>
            </View>
            {standing && !standing.isEligible ? (
              <Pill
                tone={blockedReasonTones[standing.reason ?? ""] ?? "danger"}
                label={i18n.t(
                  blockedReasonTranslations[standing.reason ?? ""] ??
                    translateKey(en.equb.draw.notEligible),
                )}
              />
            ) : selected ? (
              <Check size={18} color={colors.primary} strokeWidth={2.5} />
            ) : null}
          </View>
        );
      })}
    </>
  );
}

const RIPPLE_COLOR = "rgba(8, 126, 164, 0.14)";

function TextAction({
  icon: Icon,
  label,
  onPress,
  busy,
  disabled,
}: {
  icon?: LucideIcon;
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const color = disabled && !busy ? colors.outline : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={appI18n.t(label)}
      accessibilityState={{ disabled: Boolean(disabled), busy }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: RIPPLE_COLOR, borderless: false }}
      style={styles.textAction}
    >
      {busy ? (
        <ActivityIndicator size={14} color={colors.primary} />
      ) : Icon ? (
        <Icon size={16} color={color} />
      ) : null}
      <Text disableTranslation style={[styles.textActionLabel, { color }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function RegisteredBuyers({
  registered,
  canRegister,
  loading,
  onSave,
  selectedPosition,
}: {
  registered: { request: BuyRequest; position?: EligiblePosition }[];
  selectedPosition?: number;
  canRegister: EligiblePosition[];
  loading: boolean;
  onSave: (changes: {
    register: EligiblePosition[];
    cancel: BuyRequest[];
  }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [registering, setRegistering] = useState(false);

  // The sheet lists everyone who can register plus everyone already
  // registered (ticked); saving applies the difference.
  async function save(ids: string[]) {
    const picked = new Set(ids);
    const registeredPositions = new Set(
      registered.map(({ request }) => String(request.requesterPosition)),
    );
    // New buyers keep the order they were ticked in: it is the registration order.
    const toRegister = ids
      .filter((id) => !registeredPositions.has(id))
      .map((id) => canRegister.find((p) => String(p.positionNumber) === id))
      .filter((p): p is EligiblePosition => Boolean(p));
    const toCancel = registered
      .filter(({ request }) => !picked.has(String(request.requesterPosition)))
      .map(({ request }) => request);
    if (toRegister.length === 0 && toCancel.length === 0) return;
    setRegistering(true);
    try {
      await onSave({ register: toRegister, cancel: toCancel });
    } finally {
      setRegistering(false);
    }
  }

  function openRegisterSheet() {
    const registeredMembers = registered.map(({ request, position }) => ({
      membershipId: String(request.requesterPosition),
      memberNumber: String(request.requesterPosition),
      memberName: position ? holders(position) : request.requesterName,
    }));
    openMemberSelectionSheet({
      members: [
        ...registeredMembers,
        ...canRegister.map((p) => ({
          membershipId: String(p.positionNumber),
          memberNumber: String(p.positionNumber),
          memberName: holders(p),
        })),
      ],
      selectedMembershipIds: registeredMembers.map((m) => m.membershipId),
      confirmButtonLabel: translateKey(en.common.save),
      onConfirm: (ids) => {
        closeBottomSheet();
        void save(ids);
      },
      onCancel: closeBottomSheet,
    });
  }

  function openBuyersSheet() {
    openBottomSheet({
      title: translateKey(en.equb.draw.registeredBuyers),
      content: (
        <View>
          <TextAction
            icon={UserPlus}
            label={translateKey(en.equb.draw.registerBuyers)}
            onPress={() => {
              closeBottomSheet();
              openRegisterSheet();
            }}
            disabled={registering}
          />
          <RegisteredBuyerRows
            registered={registered}
            selectedPosition={selectedPosition}
          />
        </View>
      ),
      snapPoints: "auto",
      showCloseIcon: true,
      containerStyle: {
        header: { paddingHorizontal: 0 },
        body: { paddingHorizontal: 20, paddingBottom: 24 },
      },
    });
  }

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.cardText}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.draw.registeredBuyers)}
        </Text>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.muted, { color: colors.onSurfaceVariant }]}
        >
          {loading
            ? translateKey(en.equb.draw.loading)
            : translateKey(
                en.equb.draw
                  .membersWhoAskedToBuyThisRoundInTheOrderTheyRegistered,
              )}
        </Text>
      </View>
      {loading ? null : registered.length > 0 ? (
        <TextAction
          label={`${appI18n.t(translateKey(en.equb.draw.viewBuyers))} (${registered.length})`}
          onPress={openBuyersSheet}
        />
      ) : (
        <TextAction
          icon={UserPlus}
          label={translateKey(en.equb.draw.registerBuyers)}
          onPress={openRegisterSheet}
          busy={registering}
          disabled={canRegister.length === 0 || registering}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 2,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 4,
  },
  cardText: { gap: 1 },
  cardTitle: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  orderBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  order: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  muted: { fontSize: scale(10.5) },
  textAction: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 10,
    overflow: "hidden",
  },
  textActionLabel: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
