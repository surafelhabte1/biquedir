import {
  ContributionRouteShell,
  FormRouteMessage,
  type ContributionRouteContext,
} from "@/src/components/edir/contributions/contribution-route-shell";
import { useInvalidateContributions } from "@/src/components/edir/contributions/contribution-data";
import { ReviewPaymentRequestForm } from "@/src/components/edir/contributions/review-payment-request-form";
import { router, useLocalSearchParams } from "expo-router";

function ReviewRequestContent({
  context,
  requestId,
}: {
  context: ContributionRouteContext;
  requestId: string;
}) {
  const invalidate = useInvalidateContributions(context.scope);
  const { paymentRequests, obligations } = context.contributions.index;
  const request = paymentRequests.find(
    (item) => item.requestId === requestId && item.status === "PENDING",
  );

  if (context.actions.recordContributions !== true) {
    return (
      <FormRouteMessage
        header="Review payment request"
        title="Not allowed"
        description="You do not have permission to review payment requests."
      />
    );
  }
  if (!request) {
    return (
      <FormRouteMessage
        header="Review payment request"
        title="Request unavailable"
        description="This payment request was already reviewed or is no longer available."
      />
    );
  }

  return (
    <ReviewPaymentRequestForm
      scope={context.scope}
      request={request}
      obligation={
        obligations.find((item) => item.obligationId === request.obligationId) ?? null
      }
      onDone={async () => {
        await invalidate();
        router.back();
      }}
    />
  );
}

export default function EdirReviewPaymentRequestRoute() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  return (
    <ContributionRouteShell title="Review payment request" formHeader>
      {(context) => <ReviewRequestContent context={context} requestId={requestId ?? ""} />}
    </ContributionRouteShell>
  );
}
