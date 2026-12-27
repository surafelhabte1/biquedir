import { router, useLocalSearchParams } from "expo-router";
import { FormRouteMessage } from "@/src/components/edir/contributions/contribution-route-shell";
import { MemberPaymentRequestForm } from "@/src/components/edir/contributions/member-payment-request-form";
import { MemberContributionRouteShell } from "@/src/components/edir/contributions/member-contribution-route-shell";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function MemberPaymentRequestRoute() {
  const { obligationId } = useLocalSearchParams<{
    obligationId?: string;
  }>();
  const header = translateKey(en.edir.contributions.requestPayment);

  return (
    <MemberContributionRouteShell title={header} formHeader>
      {({ tenantId, data }) => {
        const obligation = data.obligations.find(
          (item) => item.obligationId === obligationId,
        );
        if (!obligation) {
          return (
            <FormRouteMessage
              header={header}
              title={translateKey(
                en.edir.contributions.contributionUnavailable,
              )}
              description={translateKey(
                en.edir.contributions.thisContributionRecordCouldNotBeFound,
              )}
            />
          );
        }

        if (
          obligation.canRequestPayment === false ||
          obligation.status === "CANCELLED" ||
          obligation.status === "VOID"
        ) {
          return (
            <FormRouteMessage
              header={header}
              title={translateKey(
                en.edir.contributions.paymentRequestUnavailable,
              )}
              description={translateKey(
                en.edir.contributions.onlyHeadCanRequestPayment,
              )}
            />
          );
        }

        const pendingAmount = data.paymentRequests
          .filter(
            (request) =>
              request.obligationId === obligation.obligationId &&
              request.status === "PENDING",
          )
          .reduce((total, request) => total + Number(request.amount), 0);
        const maxAmount = Math.max(
          0,
          Number(obligation.outstandingAmount) - pendingAmount,
        );
        if (!Number.isFinite(maxAmount) || maxAmount <= 0) {
          return (
            <FormRouteMessage
              header={header}
              title={translateKey(
                en.edir.contributions.paymentRequestUnavailable,
              )}
              description={translateKey(
                en.edir.contributions.noBalanceAvailableToReport,
              )}
            />
          );
        }

        return (
          <MemberPaymentRequestForm
            tenantId={tenantId}
            obligation={obligation}
            maxAmount={maxAmount}
            onDone={() => router.back()}
          />
        );
      }}
    </MemberContributionRouteShell>
  );
}
