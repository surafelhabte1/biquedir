import { useLocalSearchParams } from "expo-router";
import { EqubHistoryRoute } from "@/src/components/equb/history-screen";

export default function EqubHistoryRouteScreen() {
  const { cycleId } = useLocalSearchParams<{ cycleId?: string }>();
  return <EqubHistoryRoute cycleId={cycleId} />;
}
