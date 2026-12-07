import { ContributionRouteShell } from "@/src/components/edir/contributions/contribution-route-shell";
import { PeriodMembersScreen } from "@/src/components/edir/contributions/period-members-screen";
import { useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirContributionPeriodRoute() {
  const { periodId } = useLocalSearchParams<{ periodId: string }>();
  return (
    <ContributionRouteShell title={translateKey(en.edir.contributions.contributionPeriod)}>
      {(context) => <PeriodMembersScreen context={context} periodId={periodId ?? ""} />}
    </ContributionRouteShell>
  );
}
