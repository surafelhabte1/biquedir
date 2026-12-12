"use client";

import type { WorkspaceResolution } from "../../../../../packages/contracts/src/platform/workspace-resolution.ts";
import type { ProductCode } from "../../../../../packages/contracts/src/platform/product.ts";
import { SectionCard } from "../../components/ui";
import { formatDate } from "../../components/ui/format";
import { useT } from "../../i18n/client";
import { productPath, tenantsForProduct } from "../../lib/workspace";

export function OrganizationSwitchList({
  resolution,
  currentTenantId,
  currentProduct,
}: {
  resolution: WorkspaceResolution;
  currentTenantId: string;
  currentProduct: ProductCode;
}) {
  const t = useT();
  const orgs = tenantsForProduct(resolution, currentProduct);
  // The sidebar names the workspace you are in, so each card leads with the same name. When an
  // organization has several workspaces for this product there is no single name to use, so
  // the organization name stays.
  const displayName = (tenantId: string, tenantName: string) => {
    const workspaces = resolution.workspaces.filter(w => w.tenantId === tenantId && w.product === currentProduct);
    const names = [...new Set(workspaces.map(w => w.workspaceName).filter(Boolean))];
    return names.length === 1 ? names[0]! : tenantName;
  };

  return (
    <SectionCard>
      <nav aria-label={t("Organizations")}>
        <ul className="card-grid">
          {orgs.map((org) => {
            const current = org.tenantId === currentTenantId;
            const name = displayName(org.tenantId, org.name);
            return (
              <li key={org.tenantId}>
                <a
                  className={`entity-card organization-switch-card${current ? " is-current" : ""}`}
                  href={productPath(org.tenantId, currentProduct)}
                  aria-current={current ? "page" : undefined}
                >
                  {current && <span className="organization-switch-badge">
                    <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="m5 10.5 3.2 3.2L15 7" /></svg>
                    {t("Current organization")}
                  </span>}
                  <span className="entity-card-titles">
                    <strong className="entity-card-name">{name}</strong>
                    {name !== org.name && <span className="entity-card-sub">{org.name}</span>}
                    <span className="entity-card-sub">{t("Created")} · {org.createdAt ? formatDate(org.createdAt, t.locale) : "—"}</span>
                    {currentProduct === "EQUB" && <span className="entity-card-sub">{t("{count} EQUBs", { count: org.equbCount ?? 0 })}</span>}
                  </span>
                  <span className="entity-card-foot">
                    <span className="entity-card-open">{t("Open organization")}</span>
                    <span className="entity-card-arrow" aria-hidden="true">→</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </SectionCard>
  );
}
