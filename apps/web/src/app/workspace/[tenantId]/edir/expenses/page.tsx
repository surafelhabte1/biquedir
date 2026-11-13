import { EdirFinancialRegisterPage } from "../../../../../features/edir/financial-register-page";

export default function ExpensesRoute(props: { params: Promise<{ tenantId: string }>; searchParams: Promise<{ edir?: string }> }) {
  return EdirFinancialRegisterPage({ ...props, direction: "EXPENSE" });
}
