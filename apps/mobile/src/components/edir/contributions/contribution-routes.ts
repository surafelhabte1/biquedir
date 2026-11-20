import { router, type Href } from "expo-router";

// Navigation helpers for the nested contribution routes under
// app/edir/contributions/.
const push = (pathname: string, params: Record<string, string>) =>
  router.push({ pathname, params } as Href);

export const openContributionPeriod = (periodId: string) =>
  push("/edir/contributions/[periodId]", { periodId });

export const openContributionObligation = (obligationId: string) =>
  push("/edir/contributions/obligation/[obligationId]", { obligationId });

export const openRecordContributionPayment = (obligationId: string) =>
  push("/edir/contributions/record-payment", { obligationId });

export const openReviewPaymentRequest = (requestId: string) =>
  push("/edir/contributions/review-request", { requestId });

export const openPenalizeMembers = (periodId: string) =>
  push("/edir/contributions/penalize", { periodId });

export const openPenaltyFeeCategory = (categoryId: string) =>
  push("/edir/contributions/penalty/[categoryId]", { categoryId });

export const openAddPenaltyFee = () =>
  push("/edir/contributions/add-penalty-fee", {});
