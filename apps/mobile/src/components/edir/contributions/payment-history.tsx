import i18n from "@/i18n";
import * as Clipboard from "expo-clipboard";
import { Copy, History } from "lucide-react-native";
import type { ReactNode } from "react";
import { amount } from "./member-obligation-ui";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { EvidencePreview } from "./evidence-preview";
import {
  formatDateTime,
  formatEtb,
  paymentMethodLabel,
  type ObligationPayment,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

async function copyPaymentReference(reference: string) {
  try {
    await Clipboard.setStringAsync(reference);
    Toast.show({
      type: "success",
      text1: translateKey(en.common.copiedToClipboard),
    });
  } catch (error) {
    Toast.show({
      type: "error",
      text1: translateKey(en.common.couldNotCopyToClipboard),
      text2: getErrorMessage(error, translateKey(en.common.somethingWentWrong)),
    });
  }
}

/** Label on the left, value on the right. */
function DetailRow({
  label,
  value,
  strong = false,
  first = false,
  accessory,
}: {
  label: string;
  value: string;
  strong?: boolean;
  first?: boolean;
  accessory?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.detailRow,
        !first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.outlineVariant,
        },
      ]}
    >
      <Text
        disableTranslation
        style={[styles.detailLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <View style={styles.detailValueWrap}>
        <Text
          disableTranslation
          style={[
            strong ? styles.detailValueStrong : styles.detailValue,
            { color: colors.onSurface },
          ]}
        >
          {value}
        </Text>
        {accessory}
      </View>
    </View>
  );
}

export function PaymentHistory({
  tenantId,
  payments,
  card = false,
}: {
  tenantId: string;
  payments: ObligationPayment[];
  /** Titled card that also keeps its title when there are no payments. */
  card?: boolean;
}) {
  const { colors } = useTheme();
  const sorted = [...payments].sort((left, right) =>
    right.paidAt.localeCompare(left.paidAt),
  );

  if (card) {
    return (
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.edir.contributions.paymentHistory)}
        </Text>
        {sorted.length === 0 ? (
          <Text
            disableTranslation
            style={[
              styles.caption,
              styles.emptyStateText,
              styles.cardEmpty,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {translateKey(en.edir.contributions.noPaymentsHaveBeenRecordedYet)}
          </Text>
        ) : (
          sorted.map((payment, index) => (
            <View
              key={`${payment.paidAt}-${index}`}
              style={[
                styles.item,
                {
                  borderColor: colors.outlineVariant,
                  backgroundColor: colors.surfaceVariant,
                },
              ]}
            >
              {[
                {
                  key: "amount",
                  label: en.edir.contributions.amountEtb,
                  value: formatEtb(payment.amount),
                },
                {
                  key: "date",
                  label: en.edir.contributions.datePaid,
                  value: formatDateTime(payment.paidAt),
                },
                {
                  key: "method",
                  label: en.edir.contributions.paymentMethod,
                  value: paymentMethodLabel(payment.method),
                },
                ...(payment.reference
                  ? [
                      {
                        key: "reference",
                        label: en.common.reference,
                        value: payment.reference,
                      },
                    ]
                  : []),
              ].map((row, rowIndex, rows) => (
                <View
                  key={row.key}
                  style={[
                    styles.pairRow,
                    rowIndex < rows.length - 1 && {
                      borderBottomWidth: 1,
                      borderBottomColor: colors.outline,
                    },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[
                      styles.pairLabel,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {i18n.t(translateKey(row.label))}
                  </Text>
                  <View style={styles.pairValueWrap}>
                    <Text
                      disableTranslation
                      style={[styles.pairValue, { color: colors.onSurface }]}
                    >
                      {row.value}
                    </Text>
                    {row.key === "reference" ? (
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={translateKey(
                          en.common.copyTransactionReference,
                        )}
                        onPress={() =>
                          void copyPaymentReference(payment.reference ?? "")
                        }
                        style={styles.copyReferenceButton}
                      >
                        <Copy size={14} color={colors.primary} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              ))}
              {payment.evidence?.map((file) => (
                <EvidencePreview
                  key={file.fileId}
                  tenantId={tenantId}
                  fileId={file.fileId}
                  variant="box"
                />
              ))}
            </View>
          ))
        )}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: colors.surface,
          borderColor: colors.outlineVariant,
        },
      ]}
    >
      <View style={styles.panelHead}>
        <Text
          disableTranslation
          style={[styles.panelTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.edir.contributions.paymentHistory)}
        </Text>
      </View>

      {sorted.length === 0 ? (
        <View
          style={[styles.empty, { backgroundColor: colors.surfaceVariant }]}
        >
          <History size={18} color={colors.onSurfaceVariant} />
          <Text
            disableTranslation
            style={[styles.emptyText, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.contributions.noPaymentsHaveBeenRecordedYet)}
          </Text>
        </View>
      ) : (
        sorted.map((payment, index) => (
          <View
            key={`${payment.paidAt}-${index}`}
            style={[
              styles.entry,
              {
                backgroundColor: colors.surfaceVariant,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <DetailRow
              first
              label={formatDateTime(payment.paidAt)}
              value={`${amount(payment.amount)} ETB`}
              strong
            />
            <DetailRow
              label={translateKey(en.edir.contributions.paymentMethod)}
              value={paymentMethodLabel(payment.method)}
            />
            {payment.reference ? (
              <DetailRow
                label={translateKey(en.common.reference)}
                value={payment.reference}
                accessory={
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={translateKey(
                      en.common.copyTransactionReference,
                    )}
                    onPress={() =>
                      void copyPaymentReference(payment.reference ?? "")
                    }
                    style={styles.copyReferenceButton}
                  >
                    <Copy size={13} color={colors.primary} />
                  </TouchableOpacity>
                }
              />
            ) : null}
            {payment.evidence?.length ? (
              <View style={styles.evidence}>
                {payment.evidence.map((file) => (
                  <EvidencePreview
                    key={file.fileId}
                    tenantId={tenantId}
                    fileId={file.fileId}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 4 },
  panelHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 4,
  },
  panelTitle: { fontSize: scale(13.5), fontFamily: "PlusJakartaSansBold" },
  empty: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  emptyText: { flex: 1, fontSize: scale(11) },
  entry: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 2,
    marginTop: 4,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 34,
    paddingVertical: 6,
  },
  detailLabel: { fontSize: scale(11) },
  detailValueWrap: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  detailValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  detailValueStrong: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  evidence: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingBottom: 10,
  },
  item: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  caption: {
    fontSize: scale(11),
  },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  cardTitle: {
    fontSize: scale(13.5),
    fontFamily: "PlusJakartaSansBold",
  },
  pairRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 7,
    borderStyle: "dashed",
  },
  pairLabel: { fontSize: scale(11) },
  pairValueWrap: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  pairValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  cardEmpty: {
    fontSize: scale(11),
    paddingVertical: 2,
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  emptyStateText: {
    textAlign: "center",
  },
  copyReferenceButton: {
    padding: 6,
  },
});
