import * as Clipboard from "expo-clipboard";
import { Copy, History } from "lucide-react-native";
import { InfoRow } from "@/src/components/common/workspace-components";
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

export function PaymentHistory({
  tenantId,
  payments,
}: {
  tenantId: string;
  payments: ObligationPayment[];
}) {
  const { colors } = useTheme();
  const sorted = [...payments].sort((left, right) =>
    right.paidAt.localeCompare(left.paidAt),
  );

  return (
    <View style={styles.section}>
      {sorted.length === 0 ? (
        <View style={styles.emptyState}>
          <History size={24} color={colors.onSurfaceVariant} />
          <Text
            disableTranslation
            style={[
              styles.caption,
              styles.emptyStateText,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {translateKey(en.edir.contributions.noPaymentsHaveBeenRecordedYet)}
          </Text>
        </View>
      ) : (
        <>
          <Text
            disableTranslation
            style={[styles.title, { color: colors.onSurface }]}
          >
            {translateKey(en.edir.contributions.paymentHistory)}
          </Text>
          {sorted.map((payment, index) => (
            <View
              key={`${payment.paidAt}-${index}`}
              style={[
                styles.item,
                {
                  borderColor: colors.outline,
                  padding: 12,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              <InfoRow
                label={translateKey(en.edir.contributions.amountEtb)}
                value={formatEtb(payment.amount)}
              />
              <InfoRow
                label={translateKey(en.edir.contributions.datePaid)}
                value={formatDateTime(payment.paidAt)}
              />
              <InfoRow
                label={translateKey(en.edir.contributions.paymentMethod)}
                value={paymentMethodLabel(payment.method)}
              />
              {payment.reference ? (
                <InfoRow
                  label={translateKey(en.common.reference)}
                  value={payment.reference}
                  rightAccessory={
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
                      <Copy size={16} color={colors.primary} />
                    </TouchableOpacity>
                  }
                />
              ) : null}
              {payment.evidence?.map((file) => (
                <EvidencePreview
                  key={file.fileId}
                  tenantId={tenantId}
                  fileId={file.fileId}
                />
              ))}
            </View>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  title: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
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
