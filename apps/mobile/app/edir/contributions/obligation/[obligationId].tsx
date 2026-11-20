import { ContributionRouteShell } from "@/src/components/edir/contributions/contribution-route-shell";
import { ObligationDetailScreen } from "@/src/components/edir/contributions/obligation-detail-screen";
import { useLocalSearchParams } from "expo-router";

export default function EdirContributionObligationRoute() {
  const { obligationId } = useLocalSearchParams<{ obligationId: string }>();
  return (
    <ContributionRouteShell title="Contribution details">
      {(context) => (
        <ObligationDetailScreen context={context} obligationId={obligationId ?? ""} />
      )}
    </ContributionRouteShell>
  );
}
