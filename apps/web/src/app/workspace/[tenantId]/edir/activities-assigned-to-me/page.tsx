import { EdirFinancePage } from "../../../../../features/edir/finance-page";

export default function AssignedActivitiesPage(props: { params: Promise<{ tenantId: string }>; searchParams: Promise<{ edir?: string }> }) {
  return EdirFinancePage({ ...props, view: "obligations", standalonePage: "assigned-activities" });
}
