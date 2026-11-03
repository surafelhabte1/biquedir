"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, DirectoryTable, DirectoryToolbar, EmptyState, Field, Input, LoadingState, Notice, Select, StatusBadge } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";

type Product = "EDIR" | "EQUB";
type Tenant = { tenantId: string; name: string; tenantCode: string; canCreate: boolean; capacity: number | null; workspaceCount: number };
type Workspace = { id: string; tenantId: string; tenantName: string; tenantCode: string; name: string; status: string; createdAt: string };
type Directory = { tenants: Tenant[]; workspaces: Workspace[] };

async function readError(response: Response) {
  const payload = await response.json().catch(() => null) as { message?: string } | null;
  if (response.status === 401) return "Your session has ended. Sign in again.";
  if (response.status === 403) return payload?.message ?? "You don't have platform administration access.";
  return payload?.message ?? "The request couldn't be completed. Please try again.";
}

export function PlatformWorkspaceManager({ product }: { product: Product }) {
  const [directory, setDirectory] = useState<Directory>({ tenants: [], workspaces: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [tenantId, setTenantId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [venue, setVenue] = useState("");
  const [sessionSchedule, setSessionSchedule] = useState("");
  const [capacityOpen, setCapacityOpen] = useState(false);
  const [capacityBusy, setCapacityBusy] = useState(false);
  const [capacityTenantId, setCapacityTenantId] = useState("");
  const [capacityValue, setCapacityValue] = useState("");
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
      setDirectory(await response.json() as Directory);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load the workspace directory.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [product]);

  function openCreate() {
    const firstAvailable = directory.tenants.find((tenant) => tenant.canCreate);
    setTenantId(firstAvailable?.tenantId ?? "");
    setName(""); setDescription(""); setVenue(""); setSessionSchedule("");
    setError(""); setDialogOpen(true);
  }

  function openCapacity() {
    const tenant = directory.tenants[0];
    setCapacityTenantId(tenant?.tenantId ?? "");
    setCapacityValue(String(tenant?.capacity ?? tenant?.workspaceCount ?? 0));
    setError(""); setCapacityOpen(true);
  }

  async function saveCapacity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const capacity = Number(capacityValue);
    if (!capacityTenantId || !capacityValue.trim() || !Number.isSafeInteger(capacity)) return;
    setCapacityBusy(true); setError("");
    try {
      const response = await fetch(`/api/platform/workspaces/EDIR/entitlements/${encodeURIComponent(capacityTenantId)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ capacity }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setCapacityOpen(false);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update EDIR workspace capacity.");
    } finally {
      setCapacityBusy(false);
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tenantId || !name.trim()) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/platform/workspaces/${product}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenantId, name: name.trim(), description, venue, sessionSchedule }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setDialogOpen(false);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to create the ${product} workspace.`);
    } finally {
      setBusy(false);
    }
  }

  const canCreate = directory.tenants.some((tenant) => tenant.canCreate);
  const matchingWorkspaces = directory.workspaces.filter((workspace) => {
    const query = search.trim().toLocaleLowerCase();
    const matchesSearch = !query || [workspace.name, workspace.tenantName, workspace.tenantCode].some((value) => value.toLocaleLowerCase().includes(query));
    return matchesSearch && (statusFilter === "ALL" || workspace.status === statusFilter) && (tenantFilter === "ALL" || workspace.tenantId === tenantFilter);
  });
  const pageCount = Math.max(1, Math.ceil(matchingWorkspaces.length / pageSize));
  const visibleWorkspaces = matchingWorkspaces.slice((page - 1) * pageSize, page * pageSize);
  const organizationOptions = [...new Map(directory.workspaces.map((workspace) => [workspace.tenantId, workspace.tenantName])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }));
  const statusOptions = [...new Set(directory.workspaces.map((workspace) => workspace.status))]
    .sort().map((status) => ({ value: status, label: status.replaceAll("_", " ") }));
  const hasFilters = !!search.trim() || statusFilter !== "ALL" || tenantFilter !== "ALL";
  return (
    <div className="ui-workflow platform-workspace-manager">
      <div className="platform-management-toolbar">
        {directory.workspaces.length > 0 && <DirectoryToolbar
          search={search}
          onSearchChange={(value) => { setSearch(value); setPage(1); }}
          searchPlaceholder={`Search ${product} workspaces`}
          filters={[
            { id: "organization", label: "Organization", value: tenantFilter, onChange: (value) => { setTenantFilter(value); setPage(1); }, options: organizationOptions, allLabel: "All organizations" },
            { id: "status", label: "Status", value: statusFilter, onChange: (value) => { setStatusFilter(value); setPage(1); }, options: statusOptions, allLabel: "All statuses" },
          ]}
          onClearFilters={() => { setStatusFilter("ALL"); setTenantFilter("ALL"); setPage(1); }}
          idPrefix={`platform-${product.toLowerCase()}-directory`}
        />}
        {product === "EDIR" && directory.tenants.length > 0 && <Button type="button" variant="secondary" disabled={loading} onClick={openCapacity}>Manage capacity</Button>}
        <Button type="button" disabled={!canCreate || loading} onClick={openCreate}>Create {product}</Button>
      </div>
      {error && !dialogOpen && <Notice tone="error">{error}<Button type="button" variant="ghost" onClick={() => void load()}>Retry</Button></Notice>}
      {loading ? <LoadingState label={`Loading ${product} workspaces...`} /> : error && !dialogOpen ? null : (
        <div className="platform-workspace-list">
          {directory.workspaces.length ? (
            matchingWorkspaces.length ? <>
              <DirectoryTable caption={`${product} workspaces`} pagination={{ currentPage: page, totalPages: pageCount, totalItems: matchingWorkspaces.length, pageSize, onPageChange: setPage, onPageSizeChange: (size) => { setPageSize(size); setPage(1); } }}>
                <thead><tr><th scope="col">Workspace</th><th scope="col">Organization</th><th scope="col">Organization code</th><th scope="col">Status</th><th scope="col">Created</th></tr></thead>
                <tbody>{visibleWorkspaces.map((workspace) => <tr key={`${workspace.tenantId}:${workspace.id}`}>
                  <td><strong>{workspace.name}</strong></td>
                  <td>{workspace.tenantName}</td>
                  <td>{workspace.tenantCode}</td>
                  <td><StatusBadge status={workspace.status} /></td>
                  <td>{formatDate(workspace.createdAt)}</td>
                </tr>)}</tbody>
              </DirectoryTable>
            </> : <EmptyState title="No matching workspaces" action={hasFilters && <Button type="button" variant="secondary" onClick={() => { setSearch(""); setStatusFilter("ALL"); setTenantFilter("ALL"); setPage(1); }}>Clear filters</Button>}>Try changing the search or filter criteria.</EmptyState>
          ) : (
            <EmptyState title={`No ${product} workspaces yet`} action={canCreate && <Button type="button" onClick={openCreate}>Create {product}</Button>}>
              Create a workspace for an organization with an active {product} entitlement.
            </EmptyState>
          )}
          {!directory.tenants.length && <p className="ui-help">No active organization has an enabled {product} entitlement.</p>}
        </div>
      )}
      {dialogOpen && <Dialog title={`Create ${product} workspace`} description="Select an entitled organization and provide the workspace name." busy={busy} onClose={() => setDialogOpen(false)}>
        {error && <Notice tone="error">{error}</Notice>}
        <form noValidate onSubmit={(event) => void create(event)}>
          <fieldset disabled={busy} className="platform-create-form">
            <Field id="platform-workspace-tenant" label="Organization">
              <Select required value={tenantId} onChange={(event) => setTenantId(event.target.value)}>
                <option value="">Choose an organization</option>
                {directory.tenants.filter((tenant) => tenant.canCreate).map((tenant) => <option key={tenant.tenantId} value={tenant.tenantId}>{tenant.name} ({tenant.tenantCode})</option>)}
              </Select>
            </Field>
            <Field id="platform-workspace-name" label={`${product} name`}>
              <Input required minLength={2} maxLength={200} value={name} onChange={(event) => setName(event.target.value)} autoFocus />
            </Field>
            {product === "EQUB" && <>
              <Field id="platform-workspace-description" label="Description" optional><Input maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
              <Field id="platform-workspace-venue" label="Venue" optional><Input maxLength={300} value={venue} onChange={(event) => setVenue(event.target.value)} /></Field>
              <Field id="platform-workspace-session" label="Session schedule" optional><Input maxLength={500} value={sessionSchedule} onChange={(event) => setSessionSchedule(event.target.value)} /></Field>
            </>}
            <div className="ui-dialog-footer"><Button type="submit" disabled={busy || !tenantId || name.trim().length < 2}>{busy ? "Creating..." : `Create ${product}`}</Button></div>
          </fieldset>
        </form>
      </Dialog>}
      {capacityOpen && <Dialog title="Manage EDIR workspace capacity" description="Set the maximum number of EDIR workspaces for an entitled organization." busy={capacityBusy} onClose={() => setCapacityOpen(false)}>
        {error && <Notice tone="error">{error}</Notice>}
        <form noValidate onSubmit={(event) => void saveCapacity(event)}>
          <fieldset disabled={capacityBusy} className="platform-create-form">
            <Field id="edir-capacity-tenant" label="Organization">
              <Select required value={capacityTenantId} onChange={(event) => {
                const tenant = directory.tenants.find((item) => item.tenantId === event.target.value);
                setCapacityTenantId(event.target.value);
                setCapacityValue(String(tenant?.capacity ?? tenant?.workspaceCount ?? 0));
              }}>
                {directory.tenants.map((tenant) => <option key={tenant.tenantId} value={tenant.tenantId}>{tenant.name} ({tenant.tenantCode})</option>)}
              </Select>
            </Field>
            <Field id="edir-capacity-value" label="Maximum EDIR workspaces" hint={`Currently ${directory.tenants.find((tenant) => tenant.tenantId === capacityTenantId)?.workspaceCount ?? 0} workspace(s) exist. Capacity cannot be set below this number.`}>
              <Input type="number" required min={directory.tenants.find((tenant) => tenant.tenantId === capacityTenantId)?.workspaceCount ?? 0} max={100000} step={1} value={capacityValue} onChange={(event) => setCapacityValue(event.target.value)} />
            </Field>
            <div className="ui-dialog-footer"><Button type="submit" disabled={capacityBusy || !capacityTenantId || !capacityValue.trim() || !Number.isSafeInteger(Number(capacityValue))}>{capacityBusy ? "Saving..." : "Save capacity"}</Button></div>
          </fieldset>
        </form>
      </Dialog>}
    </div>
  );
}
