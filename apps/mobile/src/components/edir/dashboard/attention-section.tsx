import { router, type Href } from "expo-router";
import { View } from "react-native";
import {
  openContributionObligation,
  openReviewPaymentRequest,
} from "../contributions/contribution-routes";
import { AttentionCard } from "./attention-card";
import type { EdirDashboard } from "./dashboard-data";
import { formatDate, money, typeLabel } from "./format";

const openContributionTab = (tab: "contributions" | "penalty-fees") =>
  router.navigate({ pathname: "/edir/contribution", params: { tab } } as Href);

// The four review queues from the web dashboard, linked into the mobile
// screens that act on them.
export function AttentionSection({ dashboard }: { dashboard: EdirDashboard }) {
  return (
    <View accessibilityLabel="Needs attention" style={{ gap: 12 }}>
      <AttentionCard
        label="Payments awaiting review"
        count={dashboard.pendingPaymentReviews}
        tone="blue"
        onViewAll={() => openContributionTab("contributions")}
        items={dashboard.paymentReviewItems.map((item) => ({
          key: item.requestId,
          title: `#${item.memberNumber} ${item.memberName}`,
          detail: `${typeLabel(item.type)} · ${money(item.amount)} · Submitted ${formatDate(item.submittedAt)}`,
          onPress: () => openReviewPaymentRequest(item.requestId),
        }))}
      />
      <AttentionCard
        label="Family requests awaiting review"
        count={dashboard.pendingFamilyRequests}
        tone="violet"
        onViewAll={() => router.push("/edir/members" as Href)}
        items={dashboard.familyRequestItems.map((item) => ({
          key: item.requestId,
          title: `#${item.memberNumber} ${item.memberName}`,
          detail: `${item.relatedPersonName} · ${item.relationshipType.toLowerCase()} · Submitted ${formatDate(item.submittedAt)}`,
          onPress: () =>
            router.push({
              pathname: "/edir/member/[membershipId]",
              params: { membershipId: item.membershipId },
            } as Href),
        }))}
      />
      <AttentionCard
        label="Open cases"
        count={dashboard.openBenefitCases}
        tone="green"
        onViewAll={() => router.navigate("/edir/events-support" as Href)}
        items={dashboard.benefitCaseItems.map((item) => ({
          key: item.caseId,
          title: `#${item.memberNumber} ${item.memberName}`,
          detail: `${item.subjectName} · ${typeLabel(item.benefitType)} · Opened ${formatDate(item.openedAt)}`,
          onPress: () => router.navigate("/edir/events-support" as Href),
        }))}
      />
      <AttentionCard
        label="Unpaid Penalty Fees"
        count={dashboard.openObligations}
        tone="amber"
        onViewAll={() => openContributionTab("penalty-fees")}
        items={dashboard.unpaidObligationItems.map((item) => ({
          key: item.obligationId,
          title: `#${item.memberNumber} ${item.memberName}`,
          detail: `${typeLabel(item.type)} · ${money(item.amount)} · Due ${formatDate(item.dueDate)}`,
          onPress: () => openContributionObligation(item.obligationId),
        }))}
      />
    </View>
  );
}
