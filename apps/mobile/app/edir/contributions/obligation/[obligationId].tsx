import { ContributionRouteShell } from "@/src/components/edir/contributions/contribution-route-shell";
import { ObligationDetailScreen } from "@/src/components/edir/contributions/obligation-detail-screen";
import { formatDate } from "@/src/components/edir/contributions/types";
import { useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirContributionObligationRoute() {
  const { obligationId } = useLocalSearchParams<{ obligationId: string }>();
  const fallbackTitle = translateKey(en.equb.collection.paymentDetails);
  return (
    <ContributionRouteShell
      title={fallbackTitle}
      titleForContext={(context) => {
        const obligation = context.contributions.index.obligations.find(
          (item) => item.obligationId === obligationId,
        );
        if (!obligation) return fallbackTitle;
        const period =
          obligation.periodStart && obligation.periodEnd
            ? `${formatDate(obligation.periodStart)} – ${formatDate(obligation.periodEnd)}`
            : formatDate(obligation.dueDate);
        return ` #${obligation.memberNumber} . ${period}`;
      }}
    >
      {(context) => (
        <ObligationDetailScreen
          context={context}
          obligationId={obligationId ?? ""}
        />
      )}
    </ContributionRouteShell>
  );
}
