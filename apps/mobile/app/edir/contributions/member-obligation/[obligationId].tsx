import { useLocalSearchParams } from "expo-router";
import { MemberObligationDetailScreen } from "@/src/components/edir/contributions/member-obligation-detail-screen";
import { MemberContributionRouteShell } from "@/src/components/edir/contributions/member-contribution-route-shell";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function MemberObligationRoute() {
  const { obligationId } = useLocalSearchParams<{
    obligationId?: string;
  }>();
  return (
    <MemberContributionRouteShell
      title={translateKey(en.edir.contributions.paymentDetails)}
      formHeader
    >
      {(context) => (
        <MemberObligationDetailScreen
          context={context}
          obligationId={obligationId ?? ""}
        />
      )}
    </MemberContributionRouteShell>
  );
}
