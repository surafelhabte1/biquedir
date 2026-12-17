import {
  ContributionRouteShell,
  FormRouteMessage,
  type ContributionRouteContext,
} from "@/src/components/edir/contributions/contribution-route-shell";
import { EditPenaltyFeeForm } from "@/src/components/edir/contributions/edit-penalty-fee-form";
import { router, useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

function EditPenaltyContent({
  context,
  batchId,
}: {
  context: ContributionRouteContext;
  batchId: string;
}) {
  const header = translateKey(en.edir.contributions.editPenalty);
  const canManage =
    context.actions.recordContributions === true &&
    context.actions.manageOneOffObligations === true;
  const category = context.contributions.index.penaltyCategories.find(
    (item) => item.batchId === batchId,
  );

  if (!canManage) {
    return (
      <FormRouteMessage
        header={header}
        title={translateKey(en.common.notAllowed)}
        description={translateKey(
          en.edir.contributions.onlyChairpersonCanManagePenaltyFees,
        )}
      />
    );
  }
  if (!category || !category.batchId) {
    return (
      <FormRouteMessage
        header={header}
        title={translateKey(en.edir.contributions.feeAssignmentUnavailable)}
        description={translateKey(
          en.edir.contributions.feeAssignmentCouldNotBeFound,
        )}
      />
    );
  }

  return (
    <EditPenaltyFeeForm
      scope={context.scope}
      category={category}
      customObligationAmounts={
        context.contributions.index.customObligationAmounts
      }
      onDone={async () => router.back()}
    />
  );
}

export default function EditPenaltyFeeRoute() {
  const { batchId } = useLocalSearchParams<{ batchId?: string }>();
  const header = translateKey(en.edir.contributions.editPenalty);
  return (
    <ContributionRouteShell title={header} formHeader>
      {(context) => (
        <EditPenaltyContent context={context} batchId={batchId ?? ""} />
      )}
    </ContributionRouteShell>
  );
}
