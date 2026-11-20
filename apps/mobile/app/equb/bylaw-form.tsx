import type { BylawFormMode } from "@/src/components/common/bylaw/bylaw-form-screen";
import { EqubBylawFormRoute } from "@/src/components/equb/bylaw-route";
import { useLocalSearchParams } from "expo-router";

export default function EqubBylawFormScreenRoute() {
  const { mode, articleId } = useLocalSearchParams<{
    mode?: BylawFormMode;
    articleId?: string;
  }>();
  return <EqubBylawFormRoute mode={mode ?? "create"} articleId={articleId} />;
}
