import { ApplicationShell } from "../shell/application-shell";
import { TenantGrid } from "./tenant-grid";

type Product = "EDIR" | "EQUB";

type WorkspaceChoice = {
  tenantId: string;
  tenantName: string;
  product: Product;
  workspaceId: string;
  workspaceName: string;
  role: string;
  audience: "ADMIN" | "MEMBER";
};

type TenantAnalytics = {
  tenantId: string;
  name: string;
  memberCount: number;
  totalContributions: string;
  currency: string;
  activeCycles?: number;
};

type Analytics = { product: Product; tenants: TenantAnalytics[] };

export function WorkspaceLanding({ product, workspaces, analytics, profile }: {
  product: Product;
  workspaces: WorkspaceChoice[];
  analytics?: Analytics;
  profile?: { name: string | null; phone: string | null; available: boolean };
}) {
  const stats = analytics?.tenants ?? [];

  return (
    <ApplicationShell context={product} showSidebar={false} navigation={[]} pageTitle={product}
      profileName={profile?.name ?? null} profilePhone={profile?.phone ?? null} profileAvailable={profile?.available ?? false}>
      <div className="workspace-landing">
        <TenantGrid product={product} workspaces={workspaces} stats={stats} />
      </div>
    </ApplicationShell>
  );
}
