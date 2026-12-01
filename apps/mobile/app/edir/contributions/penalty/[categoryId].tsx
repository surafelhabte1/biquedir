import { ContributionRouteShell } from "@/src/components/edir/contributions/contribution-route-shell";
import { PenaltyCategoryScreen } from "@/src/components/edir/contributions/penalty-category-screen";
import { useLocalSearchParams } from "expo-router";

export default function EdirPenaltyFeeCategoryRoute() {
  const { categoryId } = useLocalSearchParams<{ categoryId: string }>();
  return (
    <ContributionRouteShell title="Penalty Fee">
      {(context) => (
        <PenaltyCategoryScreen context={context} categoryId={categoryId ?? ""} />
      )}
    </ContributionRouteShell>
  );
}
