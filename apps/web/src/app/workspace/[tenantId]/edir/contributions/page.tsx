import { EdirFinancePage } from "../../../../../features/edir/finance-page";

export default function ContributionsPage(props: { params: Promise<{ tenantId: string }>; searchParams: Promise<{ edir?: string; focusPaymentRequest?: string }> }) {
  return EdirFinancePage({ ...props, view: "contributions" });
}
