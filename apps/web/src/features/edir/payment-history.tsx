"use client"; import { useT } from "../../i18n/client";

import { PaymentEvidencePreview } from "./payment-evidence-preview";

type EvidenceFile = { fileId: string; filename: string; mediaType: string };
export type PaymentHistoryItem = {
  amount: string | null;
  currency?: string | null;
  date?: string | null;
  method?: string | null;
  reference?: string | null;
  status?: string | null;
  evidence?: EvidenceFile[] | null;
};

function formatAmount(amount: string | null, currency?: string | null) {
  if (amount === null) return "-";
  const value = Number(amount);
  const formatted = Number.isFinite(value)
    ? value.toLocaleString("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : amount;
  return `${formatted} ${currency?.trim() || "ETB"}`;
}

function formatDate(value?: string | null, locale: "en" | "am" = "en") {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString() : "-";
}

function label(value: string) {
  return value.replaceAll("_", " ").toLocaleLowerCase().replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase());
}

export function PaymentHistory({ tenantId, payments, title = "Payment history" }: {
  tenantId: string;
  payments: PaymentHistoryItem[];
  title?: string;
}) { const t = useT();
  if (!payments.length) return null;
  const chronologicalPayments = payments
    .map((payment, originalIndex) => ({ payment, originalIndex, timestamp: payment.date ? Date.parse(payment.date) : Number.NaN }))
    .sort((left, right) => {
      if (Number.isFinite(left.timestamp) && Number.isFinite(right.timestamp) && left.timestamp !== right.timestamp) return left.timestamp - right.timestamp;
      if (Number.isFinite(left.timestamp) !== Number.isFinite(right.timestamp)) return Number.isFinite(left.timestamp) ? -1 : 1;
      return left.originalIndex - right.originalIndex;
    });
  return <section className="edir-payment-history">
    <h3>{title}</h3>
    <ol>{chronologicalPayments.map(({ payment, originalIndex }, index) => <li key={`${payment.date ?? "payment"}-${originalIndex}`}>
      <div className="edir-payment-history-heading"><span>{payments.length === 1 ? t("Payment") : `Payment ${index + 1}`}</span><strong>{formatAmount(payment.amount, payment.currency)}</strong></div>
      <dl>
        {payment.date && <div><dt>{t("Paid date")}</dt><dd>{formatDate(payment.date, t.locale)}</dd></div>}
        {payment.method && <div><dt>{t("Payment method")}</dt><dd>{label(payment.method)}</dd></div>}
        {payment.reference && <div><dt>{t("Transaction ID")}</dt><dd>{payment.reference}</dd></div>}
        {payment.status && <div><dt>{t("Status")}</dt><dd>{label(payment.status)}</dd></div>}
      </dl>
      {!!payment.evidence?.length && <div className="edir-payment-history-evidence"><strong>{t("Evidence for this payment")}</strong><div className="edir-evidence-preview-list">{payment.evidence.map((file) => <PaymentEvidencePreview key={file.fileId} tenantId={tenantId} fileId={file.fileId} filename={file.filename} mediaType={file.mediaType} />)}</div></div>}
    </li>)}</ol>
  </section>;
}
