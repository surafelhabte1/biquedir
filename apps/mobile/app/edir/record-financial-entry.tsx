import {
  ContributionRouteShell,
  FormRouteMessage,
  type ContributionRouteContext,
} from "@/src/components/edir/contributions/contribution-route-shell";
import type { FinancialDirection } from "@/src/components/common/financial-register/types";
import { FinancialEntryForm } from "@/src/components/edir/financial-register/financial-entry-form";
import {
  mapEntries,
  type RegisterData,
} from "@/src/components/edir/financial-register/financial-register-screen";
import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

function RecordFinancialEntryContent({
  context,
  direction,
  entryId,
}: {
  context: ContributionRouteContext;
  direction: FinancialDirection;
  entryId?: string;
}) {
  const queryClient = useQueryClient();
  const { tenantId, workspaceId } = context.scope;
  // Edit mode reads the entry from the register list it was opened from.
  const entry = entryId
    ? mapEntries(
        queryClient.getQueryData<RegisterData>([
          "edir-financial-register",
          tenantId,
          workspaceId,
          direction,
        ]),
      ).find((item) => item.id === entryId && item.source === "MANUAL")
    : undefined;

  if (context.actions.recordContributions !== true) {
    return (
      <FormRouteMessage
        header={translateKey(en.edir.financialregister.recordIncomeOrExpense)}
        title={translateKey(en.common.notAllowed)}
        description={translateKey(
          en.edir.financialregister.youDoNotHavePermissionToRecordEntries,
        )}
      />
    );
  }

  if (entryId && !entry) {
    return (
      <FormRouteMessage
        header={translateKey(
          direction === "INCOME"
            ? en.edir.financialregister.editIncome
            : en.edir.financialregister.editExpense,
        )}
        title={translateKey(en.edir.financialregister.entryNotFound)}
        description={translateKey(en.edir.financialregister.entryNotFoundHint)}
      />
    );
  }

  return (
    <FinancialEntryForm
      entry={entry}
      tenantId={tenantId}
      workspaceId={workspaceId}
      direction={direction}
      onSaved={async () => {
        router.back();
        await queryClient.invalidateQueries({
          queryKey: ["edir-financial-register", tenantId, workspaceId],
        });
      }}
    />
  );
}

export default function EdirRecordFinancialEntryRoute() {
  const params = useLocalSearchParams<{
    direction?: string;
    entryId?: string;
  }>();
  const direction: FinancialDirection =
    params.direction === "EXPENSE" ? "EXPENSE" : "INCOME";
  return (
    <ContributionRouteShell
      title={translateKey(en.edir.financialregister.recordIncomeOrExpense)}
      formHeader
    >
      {(context) => (
        <RecordFinancialEntryContent
          context={context}
          direction={direction}
          entryId={params.entryId}
        />
      )}
    </ContributionRouteShell>
  );
}
