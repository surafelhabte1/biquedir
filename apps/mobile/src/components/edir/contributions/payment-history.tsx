import { Text } from "@/src/components/ui/text";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { EvidencePreview } from "./evidence-preview";
import {
  formatDateTime,
  formatEtb,
  paymentMethodLabel,
  type ObligationPayment,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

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
      <Text
        disableTranslation
        style={[styles.title, { color: colors.onSurface }]}
      >
        {translateKey(en.edir.contributions.paymentHistory)}
      </Text>
      {sorted.length === 0 ? (
        <Text
          disableTranslation
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(en.edir.contributions.noPaymentsHaveBeenRecordedYet)}
        </Text>
      ) : (
        sorted.map((payment, index) => (
          <View
            key={`${payment.paidAt}-${index}`}
            style={[styles.item, { borderColor: colors.outlineVariant }]}
          >
            <View style={styles.row}>
              <Text
                disableTranslation
                style={[styles.amount, { color: colors.onSurface }]}
              >
                {formatEtb(payment.amount)}
              </Text>
              <Text
                disableTranslation
                style={[styles.caption, { color: colors.onSurfaceVariant }]}
              >
                {formatDateTime(payment.paidAt)}
              </Text>
            </View>
            <Text
              disableTranslation
              style={[styles.caption, { color: colors.onSurfaceVariant }]}
            >
              {[paymentMethodLabel(payment.method), payment.reference]
                .filter(Boolean)
                .join(" · ")}
            </Text>
            {payment.evidence?.map((file) => (
              <EvidencePreview
                key={file.fileId}
                tenantId={tenantId}
                fileId={file.fileId}
                filename={file.filename}
              />
            ))}
          </View>
        ))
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
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  amount: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  caption: {
    fontSize: scale(11),
  },
});
