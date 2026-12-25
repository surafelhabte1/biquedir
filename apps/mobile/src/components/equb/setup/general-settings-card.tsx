import {
  dayLabel,
  drawModeLabel,
  formatEtb,
  frequencyLabel,
  officerRoleLabel,
  type OfficerRole,
  type EqubProfile,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { Copy, Landmark } from "lucide-react-native";
import { IconTile, Pill } from "@/src/components/ui/design-kit";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { Text } from "@/src/components/ui/text";
import { copyEqubBankAccountNumber } from "./bank-account-utils";
import { scale } from "react-native-size-matters";
import { RolePill, SetupCard, SetupRow } from "./setup-ui";

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

export function GeneralSettingsCard({
  profile,
  cycleOfficerRoles,
  onEdit,
}: {
  profile: EqubProfile;
  cycleOfficerRoles?: OfficerRole[];
  onEdit?: () => void;
}) {
  const activeOfficerRoles = profile.officerRoles ?? cycleOfficerRoles ?? [];
  const meeting = [
    profile.meetingDay ? dayLabel(profile.meetingDay) : undefined,
    profile.meetingTime || undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  const rows: { label: string; value?: string | null }[] = [
    {
      label: tr(en.equb.historyscreentsx.savingPerRound),
      value:
        profile.contributionAmount && formatEtb(profile.contributionAmount),
    },
    {
      label: tr(en.equb.historyscreentsx.savingFrequency),
      value: profile.frequencyCode && frequencyLabel(profile.frequencyCode),
    },
    ...(profile.frequencyCode === "CUSTOM" && profile.frequencyIntervalDays
      ? [
          {
            label: tr(en.edir.amountsettings.customInterval),
            value: `${profile.frequencyIntervalDays} days`,
          },
        ]
      : []),
    {
      label: tr(en.equb.setup.drawStyle),
      value: drawModeLabel(profile.drawMode),
    },
    {
      label: tr(en.equb.setup.additionalContribution),
      value:
        profile.hospitalityContribution &&
        formatEtb(profile.hospitalityContribution),
    },
    {
      label: tr(en.equb.setup.maxPositions),
      value:
        profile.memberCapacity != null
          ? String(profile.memberCapacity)
          : undefined,
    },
    { label: tr(en.common.meeting), value: meeting },
    { label: tr(en.common.venue), value: profile.venue },
    {
      label: tr(en.equb.setup.paymentDeadline),
      value:
        profile.paymentDeadlineHours != null
          ? tr(en.equb.setup.hoursBeforeDraw, {
              hours: profile.paymentDeadlineHours,
            })
          : undefined,
    },
    {
      label: tr(en.equb.setup.guarantorRequired),
      value:
        profile.guarantorRequired != null
          ? tr(profile.guarantorRequired ? en.common.yes : en.common.no)
          : undefined,
    },
  ];

  return (
    <SetupCard
      title={tr(en.equb.setup.generalSettings)}
      description={tr(en.equb.setup.savingAmountScheduleAndHowWinnersAreDrawn)}
      onEdit={onEdit}
    >
      {rows.map((row, index) => (
        <SetupRow
          key={row.label}
          label={row.label}
          value={row.value || tr(en.common.notSet)}
          muted={!row.value}
          divider={index < rows.length - 1 || activeOfficerRoles.length > 0}
        />
      ))}
      {activeOfficerRoles.length ? (
        <View style={styles.roles}>
          {activeOfficerRoles.map((role) => (
            <RolePill key={role} label={i18n.t(officerRoleLabel(role))} />
          ))}
        </View>
      ) : null}
    </SetupCard>
  );
}

/** The cycle's payout bank accounts, each with a copy action and its status. */
export function BankAccountsCard({ profile }: { profile: EqubProfile }) {
  const { colors } = useTheme();
  const accounts = profile.bankAccounts ?? [];
  return (
    <SetupCard title={tr(en.equb.setup.bankAccounts)}>
      {accounts.length ? (
        accounts.map((account, index) => (
          <View
            key={account.id}
            style={[
              styles.account,
              index < accounts.length - 1 && {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: colors.outlineVariant,
              },
            ]}
          >
            <IconTile icon={Landmark} tone="neutral" size={scale(38)} />
            <View style={styles.accountText}>
              <View style={styles.nameRow}>
                <Text
                  disableTranslation
                  numberOfLines={2}
                  style={[styles.bankName, { color: colors.onSurface }]}
                >
                  {account.bankName}
                </Text>
                <Pill
                  tone={account.isActive ? "success" : "neutral"}
                  label={tr(
                    account.isActive ? en.common.active : en.common.inactive,
                  )}
                />
              </View>
              <Text
                disableTranslation
                style={[
                  styles.accountNumber,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {account.accountNumber}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr(en.equb.setup.copyAccountNumber)}
              hitSlop={8}
              onPress={() =>
                void copyEqubBankAccountNumber(account.accountNumber)
              }
            >
              <Copy size={18} color={colors.primary} />
            </Pressable>
          </View>
        ))
      ) : (
        <SetupRow
          label={tr(en.equb.setup.bankAccounts)}
          value={tr(en.common.notSet)}
          muted
          divider={false}
        />
      )}
    </SetupCard>
  );
}

const styles = StyleSheet.create({
  roles: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingVertical: 10,
  },
  account: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  accountText: { flex: 1, minWidth: 0, gap: 2 },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  bankName: {
    flexShrink: 1,
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  accountNumber: { fontSize: scale(11.5) },
});
