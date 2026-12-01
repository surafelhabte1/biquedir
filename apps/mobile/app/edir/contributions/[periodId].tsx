import { ContributionRouteShell } from "@/src/components/edir/contributions/contribution-route-shell";
import { PeriodMembersScreen } from "@/src/components/edir/contributions/period-members-screen";
import { useLocalSearchParams } from "expo-router";

export default function EdirContributionPeriodRoute() {
  const { periodId } = useLocalSearchParams<{ periodId: string }>();
  return (
    <ContributionRouteShell title="Contribution period">
      {(context) => <PeriodMembersScreen context={context} periodId={periodId ?? ""} />}
    </ContributionRouteShell>
  );
}
