import { EqubPage, type EqubRouteProps } from "../../../../../features/equb/page";
import { AccessDenied } from "../../../../../features/workspace/context-view";

export default async function RulesPage(props: EqubRouteProps) {
  const { product } = await props.params;
  if (product !== "equb") return <AccessDenied />;
  return <EqubPage {...props} view="rules" />;
}
