import {
  SettingsCard,
  SettingsRow,
} from "@/src/components/edir/amount-settings/settings-card";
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
import { Copy } from "lucide-react-native";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { copyEqubBankAccountNumber } from "./bank-account-utils";

export function GeneralSettingsCard({
  profile,
  cycleOfficerRoles,
  onEdit,
}: {
  profile: EqubProfile;
  cycleOfficerRoles?: OfficerRole[];
  onEdit?: () => void;
}) {
  const { colors } = useTheme();
  const activeOfficerRoles =
    profile.officerRoles ?? cycleOfficerRoles ?? [];
  const rows: { label: string; value?: string }[] = [
    {
      label: translateKey(en.equb.historyscreentsx.savingPerRound),
      value:
        profile.contributionAmount && formatEtb(profile.contributionAmount),
    },
    {
      label: translateKey(en.equb.historyscreentsx.savingFrequency),
      value: profile.frequencyCode && frequencyLabel(profile.frequencyCode),
    },
    {
      label: translateKey(en.equb.setup.officerRoles),
      value: activeOfficerRoles.length
        ? activeOfficerRoles
            .map((role) => i18n.t(officerRoleLabel(role)))
            .join(", ")
        : undefined,
    },
    ...(profile.frequencyCode === "CUSTOM" && profile.frequencyIntervalDays
      ? [
          {
            label: translateKey(en.edir.amountsettings.customInterval),
            value: `${profile.frequencyIntervalDays} days`,
          },
        ]
      : []),
    {
      label: translateKey(en.equb.setup.drawStyle),
      value: drawModeLabel(profile.drawMode),
    },
    {
      label: translateKey(en.equb.setup.additionalContribution),
      value:
        profile.hospitalityContribution &&
        formatEtb(profile.hospitalityContribution),
    },
    {
      label: translateKey(en.equb.setup.maxPositions),
      value:
        profile.memberCapacity != null
          ? String(profile.memberCapacity)
          : undefined,
    },
    {
      label: translateKey(en.equb.setup.meetingDay),
      value: profile.meetingDay && dayLabel(profile.meetingDay),
    },
    {
      label: translateKey(en.equb.setup.meetingTime),
      value: profile.meetingTime,
    },
    { label: translateKey(en.common.venue), value: profile.venue },
    {
      label: translateKey(en.equb.setup.paymentDeadline),
      value:
        profile.paymentDeadlineHours != null
          ? `${profile.paymentDeadlineHours} hours before draw`
          : undefined,
    },
    {
      label: translateKey(en.equb.setup.guarantorRequired),
      value:
        profile.guarantorRequired != null
          ? profile.guarantorRequired
            ? "Yes"
            : "No"
          : undefined,
    },
  ];

  return (
    <SettingsCard
      title={translateKey(en.equb.setup.generalSettings)}
      description={translateKey(
        en.equb.setup.savingAmountScheduleAndHowWinnersAreDrawn,
      )}
      actionLabel={i18n.t(translateKey(en.common.edit))}
      onAction={onEdit}
    >
      {rows.map((row) => (
        <SettingsRow
          key={row.label}
          label={row.label}
          value={row.value || "Not set"}
          muted={!row.value}
        />
      ))}
      {profile.bankAccounts?.length ? (
        profile.bankAccounts.map((account) => (
          <View
            key={account.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingTop: 8,
              borderTopWidth: 0.5,
              borderTopColor: colors.outlineVariant,
            }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                disableTranslation
                style={{
                  color: colors.onSurface,
                  fontFamily: "PlusJakartaSansSemiBold",
                }}
              >
                {account.bankName}
              </Text>
              <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
                {account.accountNumber}
              </Text>
              <Text
                disableTranslation
                style={{ color: colors.onSurfaceVariant, fontSize: 11 }}
              >
                {translateKey(
                  account.isActive
                    ? en.equb.setup.activeBankAccount
                    : en.equb.setup.inactiveBankAccount,
                )}
              </Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={translateKey(
                en.equb.setup.copyAccountNumber,
              )}
              onPress={() =>
                void copyEqubBankAccountNumber(account.accountNumber)
              }
            >
              <Copy size={18} color={colors.primary} />
            </TouchableOpacity>
          </View>
        ))
      ) : (
        <SettingsRow
          label={translateKey(en.equb.setup.bankAccounts)}
          value={translateKey(en.common.notSet)}
          muted
        />
      )}
      {profile.bankAccountInfo ? (
        <SettingsRow
          label={translateKey(en.equb.setup.legacyBankAccountInfo)}
          value={profile.bankAccountInfo}
        />
      ) : null}
    </SettingsCard>
  );
}
