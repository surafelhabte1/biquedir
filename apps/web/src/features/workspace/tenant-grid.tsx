"use client";

import { useState } from "react";
import { SearchField } from "../../components/ui";
import { productPath } from "../../lib/workspace";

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

const ROLE_LABEL: Record<string, string> = { TENANT_ADMIN: "Admin", CHAIRPERSON: "Chairperson", SECRETARY: "Secretary", COLLECTOR: "Collector" };

function roleLabel(role: string | null, product: Product) {
  if (!role) return null;
  if (product === "EDIR" && role === "TENANT_ADMIN") return "Secretary";
  return ROLE_LABEL[role] ?? role.charAt(0) + role.slice(1).toLowerCase();
}

function money(amount: string, currency: string) {
  return new Intl.NumberFormat("en-ET", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(amount));
}

function enterHref(tenant: Tenant, product: Product) {
  return product === "EQUB" ? `/workspace/${encodeURIComponent(tenant.tenantId)}/equb/cycles` : productPath(tenant.tenantId, "EDIR");
}

export function TenantGrid({ product, tenants, stats }: { product: Product; tenants: Tenant[]; stats: TenantAnalytics[] }) {
  const [search, setSearch] = useState("");
  const statsById = new Map(stats.map(stat => [stat.tenantId, stat]));
  const query = search.trim().toLocaleLowerCase();
  const visible = tenants.filter(tenant => !query || tenant.name.toLocaleLowerCase().includes(query));

  return (
    <>
      <div className="workspace-search-bar">
        <SearchField value={search} onChange={setSearch} placeholder="Search organizations" />
      </div>
      {visible.length ? (
        <ul className="card-grid">
          {visible.map(tenant => {
            const stat = statsById.get(tenant.tenantId);
            const role = roleLabel(tenant.role, product);
            return (
              <li key={tenant.tenantId}>
                <a className="entity-card" href={enterHref(tenant, product)}>
                  <span className="entity-card-top">
                    <span className="entity-avatar" aria-hidden="true">{tenant.name.trim().charAt(0).toUpperCase() || "?"}</span>
                    <span className="entity-card-titles">
                      <span className="entity-card-name">{tenant.name}</span>
                      <span className="entity-card-sub">{tenant.isAdmin && role ? <span className="entity-card-tag">{role}</span> : "Member"}</span>
                    </span>
                  </span>
                  {stat && (
                    <span className="entity-card-stats">
                      <span className="entity-stat"><span className="entity-stat-label">Members</span><span className="entity-stat-value">{stat.memberCount}</span></span>
                      <span className="entity-stat"><span className="entity-stat-label">Contributions</span><span className="entity-stat-value">{money(stat.totalContributions, stat.currency)}</span></span>
                      {product === "EQUB" && stat.activeCycles !== undefined && <span className="entity-stat"><span className="entity-stat-label">Active</span><span className="entity-stat-value">{stat.activeCycles}</span></span>}
                    </span>
                  )}
                  <span className="entity-card-foot">
                    <span className="entity-card-open">Open</span>
                    <span className="entity-card-arrow" aria-hidden="true">→</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="workspace-empty">No matching organizations.</p>
      )}
    </>
  );
}
