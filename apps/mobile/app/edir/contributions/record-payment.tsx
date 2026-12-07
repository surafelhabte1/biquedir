import {
  ContributionRouteShell,
  FormRouteMessage,
} from "@/src/components/edir/contributions/contribution-route-shell";
import { useInvalidateContributions } from "@/src/components/edir/contributions/contribution-data";
import { RecordPaymentForm } from "@/src/components/edir/contributions/record-payment-form";
import { router, useLocalSearchParams } from "expo-router";
import type { ContributionRouteContext } from "@/src/components/edir/contributions/contribution-route-shell";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

function RecordPaymentContent({
  context,
  obligationId,
}: {
  context: ContributionRouteContext;
  obligationId: string;
}) {
  const invalidate = useInvalidateContributions(context.scope);
  const { obligations, pending } = context.contributions.index;
  const obligation = obligations.find((item) => item.obligationId === obligationId);

  if (context.actions.recordContributions !== true) {
    return (
      <FormRouteMessage
        header={translateKey(en.edir.contributions.recordPayment)}
        title={translateKey(en.common.notAllowed)}
        description={translateKey(en.edir.youDoNotHavePermissionToRecordContributionPayments)}
      />
    );
  }
  if (!obligation || Number(obligation.outstandingAmount) <= 0) {
    return (
      <FormRouteMessage
        header={translateKey(en.edir.contributions.recordPayment)}
        title={translateKey(en.edir.nothingToRecord)}
        description={translateKey(en.edir.thisContributionHasNoOutstandingBalanceOrIsNoLongerAvailable)}
      />
    );
  }
  if (pending.get(obligation.obligationId)?.length) {
    return (
      <FormRouteMessage
        header={translateKey(en.edir.contributions.recordPayment)}
        title={translateKey(en.edir.paymentRequestPending)}
        description={translateKey(en.edir.reviewTheMembersPendingPaymentRequestBeforeRecordingAnotherPayment)}
      />
    );
  }

  return (
    <RecordPaymentForm
      scope={context.scope}
      obligation={obligation}
      onDone={async () => {
        await invalidate();
        router.back();
      }}
    />
  );
}

export default function EdirRecordContributionPaymentRoute() {
  const { obligationId } = useLocalSearchParams<{ obligationId: string }>();
  return (
    <ContributionRouteShell title={translateKey(en.edir.contributions.recordPayment)} formHeader>
      {(context) => (
        <RecordPaymentContent context={context} obligationId={obligationId ?? ""} />
      )}
    </ContributionRouteShell>
  );
}
