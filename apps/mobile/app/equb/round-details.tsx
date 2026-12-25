import { MemberRoundDetailsScreen } from "@/src/components/equb/member-round-details";
import { useLocalSearchParams } from "expo-router";

export default function EqubMemberRoundDetailsRoute() {
  const { tenantId, participationId } = useLocalSearchParams<{
    tenantId: string;
    participationId: string;
  }>();
  return (
    <MemberRoundDetailsScreen
      tenantId={tenantId ?? ""}
      participationId={participationId ?? ""}
    />
  );
}
