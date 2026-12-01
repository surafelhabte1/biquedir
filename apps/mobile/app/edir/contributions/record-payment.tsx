import {
  ContributionRouteShell,
  FormRouteMessage,
} from "@/src/components/edir/contributions/contribution-route-shell";
import { useInvalidateContributions } from "@/src/components/edir/contributions/contribution-data";
import { RecordPaymentForm } from "@/src/components/edir/contributions/record-payment-form";
import { router, useLocalSearchParams } from "expo-router";
import type { ContributionRouteContext } from "@/src/components/edir/contributions/contribution-route-shell";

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
        header="Record payment"
        title="Not allowed"
        description="You do not have permission to record contribution payments."
      />
    );
  }
  if (!obligation || Number(obligation.outstandingAmount) <= 0) {
    return (
      <FormRouteMessage
        header="Record payment"
        title="Nothing to record"
        description="This contribution has no outstanding balance or is no longer available."
      />
    );
  }
  if (pending.get(obligation.obligationId)?.length) {
    return (
      <FormRouteMessage
        header="Record payment"
        title="Payment request pending"
        description="Review the member's pending payment request before recording another payment."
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
    <ContributionRouteShell title="Record payment" formHeader>
      {(context) => (
        <RecordPaymentContent context={context} obligationId={obligationId ?? ""} />
      )}
    </ContributionRouteShell>
  );
}
