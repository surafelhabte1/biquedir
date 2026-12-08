import {
  ContributionRouteShell,
  FormRouteMessage,
  type ContributionRouteContext,
} from "@/src/components/edir/contributions/contribution-route-shell";
import { useInvalidateContributions } from "@/src/components/edir/contributions/contribution-data";
import { ReviewPaymentRequestForm } from "@/src/components/edir/contributions/review-payment-request-form";
import { router, useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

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
        header={translateKey(en.edir.contributions.reviewPaymentRequest)}
        title={translateKey(en.common.notAllowed)}
        description={translateKey(en.edir.youDoNotHavePermissionToReviewPaymentRequests)}
      />
    );
  }
  if (!request) {
    return (
      <FormRouteMessage
        header={translateKey(en.edir.contributions.reviewPaymentRequest)}
        title={translateKey(en.edir.requestUnavailable)}
        description={translateKey(en.edir.thisPaymentRequestWasAlreadyReviewedOrIsNoLongerAvailable)}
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
    <ContributionRouteShell title={translateKey(en.edir.contributions.reviewPaymentRequest)} formHeader>
      {(context) => <ReviewRequestContent context={context} requestId={requestId ?? ""} />}
    </ContributionRouteShell>
  );
}
