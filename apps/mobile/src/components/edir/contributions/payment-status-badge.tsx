import { StatusIndicator } from "@/src/components/common/status";
import { paymentStatusLabel, type PaymentStatus } from "./types";

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <StatusIndicator status={paymentStatusLabel(status)} />;
}
