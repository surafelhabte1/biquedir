import { ContributionRouteShell } from "@/src/components/edir/contributions/contribution-route-shell";
import { ObligationDetailScreen } from "@/src/components/edir/contributions/obligation-detail-screen";
import { useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirContributionObligationRoute() {
  const { obligationId } = useLocalSearchParams<{ obligationId: string }>();
  return (
    <ContributionRouteShell title={translateKey(en.equb.collection.paymentDetails)}>
      {(context) => (
        <ObligationDetailScreen context={context} obligationId={obligationId ?? ""} />
      )}
    </ContributionRouteShell>
  );
}
