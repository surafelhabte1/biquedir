import { useLocalSearchParams } from "expo-router";
import { SubscriptionOverviewScreen } from "@/src/components/subscription/subscription-overview-screen";
import { SubscriptionRouteAccess } from "@/src/components/subscription/subscription-route-access";

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function SubscriptionRoute() {
  const params = useLocalSearchParams<{
    workspaceId?: string | string[];
  }>();
  const workspaceId = firstParam(params.workspaceId);

  return (
    <SubscriptionRouteAccess requestedWorkspaceId={workspaceId}>
      {(scope) => <SubscriptionOverviewScreen scope={scope} />}
    </SubscriptionRouteAccess>
  );
}
