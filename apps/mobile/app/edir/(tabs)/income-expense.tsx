import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { EdirFinancialRegisterScreen } from "@/src/components/edir/financial-register/financial-register-screen";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirIncomeExpenseRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="income-expense"
      title={translateKey(en.equb.moretsx.incomeAndExpense)}
      renderContent={({
        data,
        tenantId,
        registerRecordFinancialEntryAction,
      }) => (
        <EdirFinancialRegisterScreen
          tenantId={tenantId}
          workspaceId={data.workspace?.workspaceId ?? ""}
          canRead={Boolean(data.workspace?.workspaceId) && data.actions?.readContributions === true}
          canManage={Boolean(data.workspace?.workspaceId) && data.actions?.recordContributions === true}
          registerHeaderAction={registerRecordFinancialEntryAction}
        />
      )}
    />
  );
}
