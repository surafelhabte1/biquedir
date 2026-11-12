import { EdirFinancialRegisterPage } from "../../../../../features/edir/financial-register-page";

export default function IncomeRoute(props: { params: Promise<{ tenantId: string }>; searchParams: Promise<{ edir?: string }> }) {
  return EdirFinancialRegisterPage({ ...props, direction: "INCOME" });
}
