import Home from "@/src/components/edir/edir-workspace";
import EqubWorkspace from "@/src/components/equb/equb-workspace";
import { useTenantStore } from "@/src/store/tenant.store";

export default function WorkspaceHome() {
  const product = useTenantStore((state) => state.tenant?.product);
  if (product === "EQUB") return <EqubWorkspace />;
  return <Home />;
}
