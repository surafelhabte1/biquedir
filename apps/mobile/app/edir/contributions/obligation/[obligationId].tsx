import { ContributionRouteShell } from "@/src/components/edir/contributions/contribution-route-shell";
import {
  ObligationDetailScreen,
  ObligationHeaderStatus,
  ObligationHeaderTitle,
} from "@/src/components/edir/contributions/obligation-detail-screen";
import { useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirContributionObligationRoute() {
  const { obligationId } = useLocalSearchParams<{ obligationId: string }>();
  const fallbackTitle = translateKey(en.equb.collection.paymentDetails);
  return (
    <ContributionRouteShell
      title={fallbackTitle}
      animateBackIcon={false}
      titleForContext={(context) => {
        const obligation = context.contributions.index.obligations.find(
          (item) => item.obligationId === obligationId,
        );
        if (!obligation) return fallbackTitle;
        return (
          <ObligationHeaderTitle context={context} obligation={obligation} />
        );
      }}
      headerRightForContext={(context) => {
        const obligation = context.contributions.index.obligations.find(
          (item) => item.obligationId === obligationId,
        );
        return obligation ? (
          <ObligationHeaderStatus context={context} obligation={obligation} />
        ) : null;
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
