"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, DirectoryTable, DirectoryToolbar, EmptyState, LoadingState, Notice, StatusBadge, WorkspaceSetupFields } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { workspaceFormErrors, workspaceFormPayload, workspaceFormValues } from "../../lib/workspace-form";

type Product = "EDIR" | "EQUB";
type Tenant = { tenantId: string; name: string; tenantCode: string; canCreate: boolean };
type Workspace = { id: string; tenantId: string; tenantName: string; organizationCode?: string; name: string; status: string; createdAt: string; description?: string; administratorName?: string; administratorPhone?: string; registrationRequest?: boolean };
type RegistrationRequest = { id: string; name: string; description?: string; administratorName: string; administratorPhone: string; status: "PENDING"; submittedAt: string };
type Directory = { tenants: Tenant[]; workspaces: Workspace[]; registrationRequests: RegistrationRequest[] };

function parseDirectory(value: unknown): Directory {
  if (!value || typeof value !== "object") throw new Error("The platform directory response is invalid.");
  const directory = value as Partial<Directory>;
  return {
    tenants: Array.isArray(directory.tenants) ? directory.tenants : [],
    workspaces: Array.isArray(directory.workspaces)
      ? directory.workspaces.filter((workspace) => workspace.status !== "DECOMMISSIONED")
      : [],
    registrationRequests: Array.isArray(directory.registrationRequests) ? directory.registrationRequests : [],
  };
}

async function readError(response: Response) {
  const payload = await response.json().catch(() => null) as { message?: string } | null;
  if (response.status === 401) return "Your session has ended. Sign in again.";
  if (response.status === 403) return payload?.message ?? "You don't have platform administration access.";
  return payload?.message ?? "The request couldn't be completed. Please try again.";
}

export function PlatformWorkspaceManager({ product }: { product: Product }) {
  const contactRole = product === "EDIR" ? "Secretary" : "Admin";
  const [directory, setDirectory] = useState<Directory>({ tenants: [], workspaces: [], registrationRequests: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedWorkspace, setSelectedWorkspace] = useState<Workspace | null>(null);
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [tenantFilter, setTenantFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/platform/workspaces/${product}`, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(await readError(response));
      setDirectory(parseDirectory(await response.json()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load the workspace directory.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [product]);

  function openCreate() {
    setCreateErrors({});
    setError(""); setDialogOpen(true);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const invalid = workspaceFormErrors(product, workspaceFormValues(new FormData(form)));
    setCreateErrors(invalid);
    if (Object.keys(invalid).length) {
      form.querySelector<HTMLElement>(`[name="${Object.keys(invalid)[0]}"]`)?.focus();
      return;
    }
    const setup = workspaceFormPayload(new FormData(form));
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`/api/platform/workspaces/${product}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(setup),
      });
      if (!response.ok) throw new Error(await readError(response));
      const created = await response.json() as { administratorName?: string; administratorPhone?: string; name?: string };
      setDialogOpen(false);
      setSuccess(`${created.name ?? product} created. ${created.administratorName ?? `The ${contactRole.toLowerCase()}`} can open Sign in → Set up your password with OTP and use ${created.administratorPhone ?? "their registered phone number"}.`);
      setPage(1);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to create the ${product} workspace.`);
    } finally {
      setBusy(false);
    }
  }

  async function approveRegistrationRequest(request: Workspace) {
    if (!request.registrationRequest) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/platform/workspaces/${product}/registrations/${request.id}/approve`, {
        method: "POST",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error(await readError(response));
      setSelectedWorkspace(null);
      setPage(1);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to approve the ${product} registration.`);
    } finally {
      setBusy(false);
    }
  }

  async function changeRegistrationStatus(request: Workspace, status: "REJECTED") {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/platform/workspaces/${product}/registrations/${request.id}/status`, {
        method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setSelectedWorkspace(null); setPage(1); await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to reject the ${product} registration.`);
    } finally { setBusy(false); }
  }

  async function changeWorkspaceStatus(workspace: Workspace, status: "ACTIVE" | "SUSPENDED") {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/platform/workspaces/${product}/workspaces/${encodeURIComponent(workspace.tenantId)}/${encodeURIComponent(workspace.id)}/status`, {
        method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setSelectedWorkspace(null); await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to change the ${product} status.`);
    } finally { setBusy(false); }
  }

  async function deleteSelected(workspace: Workspace) {
    const approved = !workspace.registrationRequest;
    const message = approved
      ? `Remove ${workspace.name} permanently from the ${product} directory? It will disappear from this list and access will be blocked. Records remain archived for audit.`
      : `Delete the pending ${product} registration for ${workspace.name}? This cannot be undone.`;
    if (!window.confirm(message)) return;
    setBusy(true); setError("");
    try {
      const path = workspace.registrationRequest
        ? `/api/platform/workspaces/${product}/registrations/${encodeURIComponent(workspace.id)}`
        : `/api/platform/workspaces/${product}/workspaces/${encodeURIComponent(workspace.tenantId)}/${encodeURIComponent(workspace.id)}`;
      const response = await fetch(path, { method: "DELETE", credentials: "same-origin" });
      if (!response.ok) throw new Error(await readError(response));
      setDirectory((current) => ({
        ...current,
        workspaces: current.workspaces.filter((item) => item.id !== workspace.id || item.tenantId !== workspace.tenantId),
      }));
      setSelectedWorkspace(null); setPage(1); await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to delete the ${product}.`);
    } finally { setBusy(false); }
  }

  const canCreate = true;
  const tableRows: Workspace[] = [
    ...directory.workspaces,
    ...directory.registrationRequests.map((request) => ({
      id: request.id, tenantId: "", tenantName: "", name: request.name, status: request.status,
      createdAt: request.submittedAt, description: request.description,
      administratorName: request.administratorName, administratorPhone: request.administratorPhone,
      registrationRequest: true,
    })),
  ];
  const matchingWorkspaces = tableRows.filter((workspace) => {
    const query = search.trim().toLocaleLowerCase();
    const matchesSearch = !query || workspace.name.toLocaleLowerCase().includes(query) || workspace.administratorName?.toLocaleLowerCase().includes(query) || workspace.administratorPhone?.includes(query);
    return matchesSearch && (statusFilter === "ALL" || workspace.status === statusFilter) && (tenantFilter === "ALL" || workspace.tenantId === tenantFilter);
  }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const pageCount = Math.max(1, Math.ceil(matchingWorkspaces.length / pageSize));
  const visibleWorkspaces = matchingWorkspaces.slice((page - 1) * pageSize, page * pageSize);
  const tenantOptions = directory.tenants
    .map((tenant) => ({ value: tenant.tenantId, label: tenant.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const statusOptions = ["PENDING", "SETUP", "ACTIVE", "SUSPENDED"]
    .map((status) => ({ value: status, label: status.replaceAll("_", " ") }));
  const hasFilters = !!search.trim() || statusFilter !== "ALL" || tenantFilter !== "ALL";
  return (
    <div className="ui-workflow platform-workspace-manager">
      <div className="platform-management-toolbar">
        <DirectoryToolbar
          search={search}
          onSearchChange={(value) => { setSearch(value); setPage(1); }}
          searchPlaceholder={`Search ${product} names`}
          filters={[
            { id: "tenant", label: "Tenant", value: tenantFilter, onChange: (value) => { setTenantFilter(value); setPage(1); }, options: tenantOptions, allLabel: "All tenants" },
            { id: "status", label: "Status", value: statusFilter, onChange: (value) => { setStatusFilter(value); setPage(1); }, options: statusOptions, allLabel: "All statuses" },
          ]}
          onClearFilters={() => { setStatusFilter("ALL"); setTenantFilter("ALL"); setPage(1); }}
          idPrefix={`platform-${product.toLowerCase()}-directory`}
        />
        <Button type="button" onClick={openCreate}>Create {product}</Button>
      </div>
      {error && !dialogOpen && <Notice tone="error">{error}<Button type="button" variant="ghost" onClick={() => void load()}>Retry</Button></Notice>}
      {success && !dialogOpen && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
      {loading ? <LoadingState label={`Loading ${product} names...`} /> : error && !dialogOpen ? null : (
        <div className="platform-workspace-list">
          {tableRows.length ? (
            matchingWorkspaces.length ? <>
              <DirectoryTable caption={`${product} names`} pagination={{ currentPage: page, totalPages: pageCount, totalItems: matchingWorkspaces.length, pageSize, onPageChange: setPage, onPageSizeChange: (size) => { setPageSize(size); setPage(1); } }}>
                <thead><tr><th scope="col">{product} name</th><th scope="col">{contactRole} name</th><th scope="col">{contactRole} phone</th><th scope="col">Code</th><th scope="col">Status</th><th scope="col">Submitted / created</th></tr></thead>
                <tbody>{visibleWorkspaces.map((workspace) => <tr
                  key={`${workspace.registrationRequest ? "request" : workspace.tenantId}:${workspace.id}`}
                  className="platform-workspace-row"
                  tabIndex={0}
                  aria-label={`View ${workspace.name} details`}
                  aria-expanded={selectedWorkspace?.id === workspace.id}
                  onClick={() => setSelectedWorkspace(workspace)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedWorkspace(workspace);
                    }
                  }}
                >
                  <td><strong>{workspace.name}</strong></td>
                  <td>{workspace.administratorName ?? "Not provided"}</td>
                  <td>{workspace.administratorPhone ?? "Not provided"}</td>
                  <td>{workspace.organizationCode ?? (workspace.registrationRequest ? "Awaiting approval" : "—")}</td>
                  <td><StatusBadge status={workspace.status} /></td>
                  <td>{formatDate(workspace.createdAt)}</td>
                </tr>)}</tbody>
              </DirectoryTable>
            </> : <EmptyState title={`No matching ${product} names`} action={hasFilters && <Button type="button" variant="secondary" onClick={() => { setSearch(""); setStatusFilter("ALL"); setTenantFilter("ALL"); setPage(1); }}>Clear filters</Button>}>Try changing the search or filter criteria.</EmptyState>
          ) : (
            <EmptyState title={`No ${product} names yet`} action={canCreate && <Button type="button" onClick={openCreate}>Create {product}</Button>}>
              Create a {product} to get started.
            </EmptyState>
          )}
          {!directory.tenants.length && !tableRows.length && <p className="ui-help">No active {product} entitlement is available.</p>}
        </div>
      )}
      {dialogOpen && <Dialog title={`Create ${product}`} description={`A code will be generated automatically. This ${product} will have its own organization. Enter the ${product} name and ${contactRole.toLowerCase()} details.`} busy={busy} onClose={() => setDialogOpen(false)}>
        {error && <Notice tone="error">{error}</Notice>}
        <form noValidate onSubmit={(event) => void create(event)}>
          <fieldset disabled={busy} className="platform-create-form">
            <WorkspaceSetupFields product={product} idPrefix="platform-workspace" errors={createErrors} disabled={busy} />
            <div className="ui-dialog-footer"><Button type="submit" disabled={busy}>{busy ? "Creating..." : `Create ${product}`}</Button></div>
          </fieldset>
        </form>
      </Dialog>}
      {selectedWorkspace && <Dialog
        title={selectedWorkspace.name}
        description={selectedWorkspace.registrationRequest ? `${product} registration request` : `${product} details`}
        busy={busy}
        placement="right"
        onClose={() => setSelectedWorkspace(null)}
      >
        {error && <Notice tone="error">{error}</Notice>}
        <dl className="ui-config-grid platform-workspace-details">
          <div><dt>{product} name</dt><dd>{selectedWorkspace.name}</dd></div>
          <div><dt>Code</dt><dd>{selectedWorkspace.organizationCode ?? (selectedWorkspace.registrationRequest ? "Assigned on approval" : "—")}</dd></div>
          <div><dt>{contactRole} name</dt><dd>{selectedWorkspace.administratorName ?? "Not provided"}</dd></div>
          <div><dt>{contactRole} phone</dt><dd>{selectedWorkspace.administratorPhone ?? "Not provided"}</dd></div>
          <div><dt>Status</dt><dd><StatusBadge status={selectedWorkspace.status} /></dd></div>
          <div><dt>{selectedWorkspace.registrationRequest ? "Submitted" : "Created"}</dt><dd>{formatDate(selectedWorkspace.createdAt)}</dd></div>
          <div className="platform-workspace-detail-description"><dt>Description</dt><dd>{selectedWorkspace.description || "No description provided."}</dd></div>
        </dl>
        <div className="ui-dialog-footer platform-workspace-actions">
          {selectedWorkspace.registrationRequest ? <>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => void deleteSelected(selectedWorkspace)}>Delete request</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void changeRegistrationStatus(selectedWorkspace, "REJECTED")}>Reject</Button>
            <Button type="button" disabled={busy} onClick={() => void approveRegistrationRequest(selectedWorkspace)}>{busy ? "Approving..." : `Approve ${product}`}</Button>
          </> : <>
            <Button type="button" variant="ghost" disabled={busy || selectedWorkspace.status === "DECOMMISSIONED"} onClick={() => void deleteSelected(selectedWorkspace)}>Delete</Button>
            {selectedWorkspace.status !== "DECOMMISSIONED" && <Button type="button" variant="secondary" disabled={busy || selectedWorkspace.status === "SETUP"} onClick={() => void changeWorkspaceStatus(selectedWorkspace, selectedWorkspace.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED")}>
              {selectedWorkspace.status === "SUSPENDED" ? `Activate ${product}` : `Suspend ${product}`}
            </Button>}
            {selectedWorkspace.status === "SETUP" && <Button type="button" disabled={busy} onClick={() => void changeWorkspaceStatus(selectedWorkspace, "ACTIVE")}>Activate {product}</Button>}
          </>}
        </div>
      </Dialog>}
    </div>
  );
}
