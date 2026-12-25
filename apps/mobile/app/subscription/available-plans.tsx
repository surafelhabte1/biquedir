import { useLocalSearchParams } from "expo-router";
import { AvailablePlansScreen } from "@/src/components/subscription/available-plans-screen";
import { SubscriptionRouteAccess } from "@/src/components/subscription/subscription-route-access";

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function AvailableSubscriptionPlansRoute() {
  const params = useLocalSearchParams<{
    workspaceId?: string | string[];
    cycleId?: string | string[];
    action?: string | string[];
  }>();
  const workspaceId = firstParam(params.workspaceId);
  const cycleId = firstParam(params.cycleId);
  const action = firstParam(params.action);

  return (
    <SubscriptionRouteAccess requestedWorkspaceId={workspaceId}>
      {(scope) => (
        <AvailablePlansScreen scope={scope} cycleId={cycleId} action={action} />
      )}
    </SubscriptionRouteAccess>
  );
}
