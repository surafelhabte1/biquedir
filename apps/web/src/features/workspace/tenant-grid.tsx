"use client";

import { useState } from "react";
import { SearchField } from "../../components/ui";
import { workspaceContextPath } from "../../lib/workspace";
import { useT } from "../../i18n/client";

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

const ROLE_LABEL: Record<string, string> = {
  TENANT_ADMIN: "Admin",
  CHAIRPERSON: "Chairperson",
  SECRETARY: "Secretary",
  COLLECTOR: "Collector",
};

function roleLabel(role: string | null, product: Product) {
  if (!role) return null;
  if (product === "EDIR" && role === "TENANT_ADMIN") return "Secretary";
  if (role.includes("MEMBER")) return "Member";
  return ROLE_LABEL[role] ?? role.charAt(0) + role.slice(1).toLowerCase();
}

function enterHref(workspace: WorkspaceChoice) {
  return workspaceContextPath(workspace);
}

export function TenantGrid({ product, workspaces, stats }: { product: Product; workspaces: WorkspaceChoice[]; stats: TenantAnalytics[] }) {
  const t = useT();
  const [search, setSearch] = useState("");
  const statsById = new Map(stats.map(stat => [stat.tenantId, stat]));
  const query = search.trim().toLocaleLowerCase();
  const visible = workspaces.filter(workspace => !query
    || workspace.workspaceName.toLocaleLowerCase().includes(query)
    || workspace.tenantName.toLocaleLowerCase().includes(query));

  return (
    <section className="workspace-picker" aria-label={t("{product} workspaces", { product: t(product) })}>
      <div className="workspace-picker-hero">
        <div className="workspace-picker-copy">
          <span className="workspace-picker-product">{t("{product} workspace access", { product: t(product) })}</span>
          <h2>{t("Select your {product} workspace", { product: t(product) })}</h2>
          <p>{t("Choose an organization below to continue to its workspace.")}</p>
        </div>
        <div className="workspace-picker-total" aria-live="polite">
          <strong>{visible.length}</strong>
          <span>{t(visible.length === 1 ? "organization" : "organizations")}</span>
        </div>
      </div>

      <div className="workspace-picker-toolbar">
        <SearchField value={search} onChange={setSearch} placeholder={t("Search organizations")} />
        {search && <span className="workspace-picker-result">{t("Showing {shown} of {total}", { shown: visible.length, total: workspaces.length })}</span>}
      </div>

      {visible.length ? (
        <ul className="workspace-picker-grid" aria-label={t("Available organizations")}>
          {visible.map(workspace => {
            const stat = statsById.get(workspace.tenantId);
            const role = roleLabel(workspace.role, product);
            return (
              <li key={`${workspace.tenantId}:${workspace.product}:${workspace.workspaceId}`}>
                <a className="workspace-picker-card" href={enterHref(workspace)}>
                  <span className="workspace-picker-card-main">
                    <span className="workspace-picker-mark" aria-hidden="true">{workspace.workspaceName.trim().charAt(0).toUpperCase() || "?"}</span>
                    <span className="workspace-picker-names">
                      <span className="workspace-picker-card-title">{workspace.workspaceName}</span>
                      <span className="workspace-picker-tenant">{workspace.tenantName}</span>
                    </span>
                    <span className="workspace-picker-open-icon" aria-hidden="true" />
                  </span>
                  <span className="workspace-picker-card-foot">
                    <span className="workspace-picker-role">{role ? t(role) : t("Workspace access")}</span>
                    {stat && <span className="workspace-picker-meta">{t(stat.memberCount === 1 ? "{count} member" : "{count} members", { count: stat.memberCount })}</span>}
                    {product === "EQUB" && stat?.activeCycles !== undefined && <span className="workspace-picker-meta">{t("{count} active cycles", { count: stat.activeCycles })}</span>}
                    <span className="workspace-picker-open-label">{t("Open workspace")} <span className="workspace-picker-arrow" aria-hidden="true" /></span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="workspace-picker-empty">
          <span className="workspace-picker-empty-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m16 16 5 5" /></svg>
          </span>
          <strong>{workspaces.length ? t("No matching organizations") : t("No {product} workspaces available", { product: t(product) })}</strong>
          <span>{workspaces.length ? t("Try another organization name.") : t("Workspaces you can access will appear here.")}</span>
        </div>
      )}
    </section>
  );
}
