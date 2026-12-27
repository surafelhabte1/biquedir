import { ContributionRouteShell } from "@/src/components/edir/contributions/contribution-route-shell";
import { PeriodMembersScreen } from "@/src/components/edir/contributions/period-members-screen";
import { formatMonthYear } from "@/src/components/edir/contributions/types";
import { useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EdirContributionPeriodRoute() {
  const { periodId } = useLocalSearchParams<{ periodId: string }>();
  const fallbackTitle = translateKey(en.edir.contributions.contributionPeriod);
  return (
    <ContributionRouteShell
      title={fallbackTitle}
      titleForContext={(context) => {
        const period = context.contributions.index.periods.find(
          (item) => item.id === periodId,
        );
        return period ? formatMonthYear(period.dueDate) : fallbackTitle;
      }}
    >
      {(context) => (
        <PeriodMembersScreen context={context} periodId={periodId ?? ""} />
      )}
    </ContributionRouteShell>
  );
}
