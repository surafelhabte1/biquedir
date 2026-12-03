import type { WorkspaceResolution } from "../../../../../packages/contracts/src/platform/workspace-resolution.ts";
import type { ProductCode } from "../../../../../packages/contracts/src/platform/product.ts";
import { SectionCard } from "../../components/ui";
import { productPath, tenantsForProduct } from "../../lib/workspace";

// Lists the OTHER organizations the user has WITHIN the current workspace/product, as a normal page
// inside the workspace shell (sidebar + header preserved). Switching the product (EDIR ↔ EQUB) is a
// separate control in the nav bar; this only moves between organizations of the same product.
export function OrganizationSwitchList({
  resolution,
  currentTenantId,
  currentProduct,
}: {
  resolution: WorkspaceResolution;
  currentTenantId: string;
  currentProduct: ProductCode;
}) {
  const orgs = tenantsForProduct(resolution, currentProduct);

  return (
    <SectionCard title="Switch organization" description={`Choose which ${currentProduct} organization to work in.`}>
      <nav aria-label="Organizations" className="workspace-choices">
        {orgs.map((org) => {
          const current = org.tenantId === currentTenantId;
          return (
            <a
              className="destination-link"
              key={org.tenantId}
              href={productPath(org.tenantId, currentProduct)}
              aria-current={current ? "page" : undefined}
            >
              <span>{org.name}{current ? " · current" : ""}</span>
              <span aria-hidden="true">→</span>
            </a>
          );
        })}
      </nav>
    </SectionCard>
  );
}
