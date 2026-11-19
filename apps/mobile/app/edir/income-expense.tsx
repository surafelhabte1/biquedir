import { EdirDefaultPage } from "@/src/components/edir/default-page";
import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";

export default function EdirIncomeExpenseRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="income-expense"
      title="Income and expense"
      showBackIcon
      renderContent={() => (
        <EdirDefaultPage
          title="Income and expense"
          description="Organization income and expense records will be available here."
        />
      )}
    />
  );
}
