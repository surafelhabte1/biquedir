import { ApplicationShell } from "../shell/application-shell";
import { SummaryMetric } from "../../components/ui";
import { TenantBars } from "./tenant-bars";
import { TenantGrid } from "./tenant-grid";

type Product = "EDIR" | "EQUB";

type Tenant = {
  tenantId: string;
  name: string;
  products: Product[];
  role: string | null;
  isAdmin: boolean;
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

function money(amount: string, currency: string) {
  return new Intl.NumberFormat("en-ET", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(amount));
}

export function WorkspaceLanding({ product, tenants, analytics, switchTo }: {
  product: Product;
  tenants: Tenant[];
  analytics?: Analytics;
  switchTo?: { label: string; href: string };
}) {
  const stats = analytics?.tenants ?? [];
  const currency = stats.find(stat => stat.currency)?.currency ?? "ETB";
  const totalMembers = stats.reduce((sum, stat) => sum + stat.memberCount, 0);
  const totalContributions = stats.reduce((sum, stat) => sum + Number(stat.totalContributions), 0);
  const totalActiveCycles = stats.reduce((sum, stat) => sum + (stat.activeCycles ?? 0), 0);

  return (
    <ApplicationShell context={product} canSwitch={Boolean(switchTo)} switchTo={switchTo} showSidebar={false} navigation={[]} pageTitle={product}>
      <div className="workspace-landing">
        <TenantGrid product={product} tenants={tenants} stats={stats} />

        {stats.length > 0 && (
          <section className="workspace-analytics" aria-label="Workspace analytics">
            <h2 className="workspace-section-title">Overview</h2>
            <div className="ui-summary">
              <SummaryMetric label="Tenants" value={stats.length} />
              <SummaryMetric label="Members" value={totalMembers} />
              <SummaryMetric label="Contributions" value={money(String(totalContributions), currency)} />
              {product === "EQUB" && <SummaryMetric label="Active cycles" value={totalActiveCycles} />}
            </div>
            {stats.length > 1 && (
              <div className="workspace-charts">
                <TenantBars
                  title="Contributions per tenant"
                  format={currency}
                  data={stats.map(stat => ({ label: stat.name, value: Number(stat.totalContributions), display: money(stat.totalContributions, stat.currency) }))}
                />
                <TenantBars
                  title="Members per tenant"
                  data={stats.map(stat => ({ label: stat.name, value: stat.memberCount, display: String(stat.memberCount) }))}
                />
              </div>
            )}
          </section>
        )}
      </div>
    </ApplicationShell>
  );
}
