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

  return (
    <SectionCard>
      <nav aria-label={t("Organizations")}>
        <ul className="card-grid">
          {orgs.map((org) => {
            const current = org.tenantId === currentTenantId;
            return (
              <li key={org.tenantId}>
                <a
                  className="entity-card"
                  href={productPath(org.tenantId, currentProduct)}
                  aria-current={current ? "page" : undefined}
                >
                  <span className="entity-card-titles">
                    <strong className="entity-card-name">{org.name}</strong>
                    <span className="entity-card-sub">{t("Created")} · {org.createdAt ? formatDate(org.createdAt, t.locale) : "—"}</span>
                    {currentProduct === "EQUB" && <span className="entity-card-sub">{t("{count} EQUBs", { count: org.equbCount ?? 0 })}</span>}
                  </span>
                  <span className="entity-card-foot">
                    <span className="entity-card-open">{current ? t("Current organization") : t("Open organization")}</span>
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
