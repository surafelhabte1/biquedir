"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, DataTable, DirectoryTable, DirectoryToolbar, EmptyState, LoadingState, Notice, StatusBadge, WorkspaceSetupFields, ConfirmationDialog, Field, Input, Select } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { workspaceFormErrors, workspaceFormPayload, workspaceFormValues } from "../../lib/workspace-form";

type Product = "EDIR" | "EQUB";
type Cycle = { equbCycleId: string; name: string; lifecycleStatus: string; equbWorkspaceId: string; workspaceName: string; finishedRounds: number; collectionRoundsTotal: number; currentCollectionRound: number | null; createdAt: string; subscriptionPlanName?: string | null; subscriptionTierName?: string | null; billingInterval?: string | null; priceEtb?: string | null };
type CycleRequest = { id: string; tenantId: string; tenantName: string; workspaceId: string; workspaceName: string; status: "PENDING" | "APPROVED" | "REJECTED"; requestedAt: string; reviewedAt?: string; reviewNote?: string; predecessorCycleId?: string; createdCycleId?: string };
type Tenant = { tenantId: string; name: string; tenantCode: string; canCreate: boolean };
type Workspace = { id: string; tenantId: string; tenantName: string; organizationCode?: string; name: string; status: string; createdAt: string; description?: string; administratorPhone?: string; registrationRequest?: boolean; suspensionReason?: "SUBSCRIPTION_LAPSED"; subscriptionPlan?: { planId: string; name: string; tierName: string | null; billingInterval: string; priceEtb: string; startedAt?: string; expiresAt?: string | null } };
type RegistrationRequest = { id: string; name: string; description?: string; administratorPhone: string; status: "PENDING"; submittedAt: string };
type SubscriptionPlan = { planId: string; productCode: Product; tierName: string | null; name: string; billingInterval: "MONTHLY" | "YEARLY" | "PER_CYCLE"; priceEtb: string; status: "ACTIVE" | "ARCHIVED" };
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
  const contactRole = "Secretary";
  const [directory, setDirectory] = useState<Directory>({ tenants: [], workspaces: [], registrationRequests: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedWorkspace, setSelectedWorkspace] = useState<Workspace | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [plansError, setPlansError] = useState("");
  const [createPlanId, setCreatePlanId] = useState("");
  const [approvalPlanId, setApprovalPlanId] = useState("");
  const [workspacePlanId, setWorkspacePlanId] = useState("");
  const [cyclePlanByRequest, setCyclePlanByRequest] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<Workspace | null>(null);
  const [rejectCycleTarget, setRejectCycleTarget] = useState<CycleRequest | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [confirmationError, setConfirmationError] = useState("");
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [tenantFilter, setTenantFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [cyclesByTenant, setCyclesByTenant] = useState<Record<string, Cycle[] | "loading" | "error">>({});
  const [cycleRequestsByWorkspace, setCycleRequestsByWorkspace] = useState<Record<string, CycleRequest[] | "loading" | "error">>({});

  async function reloadCycles(tenantId: string) {
    try {
      const response = await fetch(`/api/platform/workspaces/EQUB/tenants/${encodeURIComponent(tenantId)}/cycles`, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as { cycles: Cycle[] };
      setCyclesByTenant((prev) => ({ ...prev, [tenantId]: data.cycles }));
      return data.cycles;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load cycles.");
      setCyclesByTenant((prev) => ({ ...prev, [tenantId]: "error" }));
      return undefined;
    }
  }

  async function reloadCycleRequests(tenantId: string, workspaceId: string) {
    setCycleRequestsByWorkspace((prev) => ({ ...prev, [workspaceId]: "loading" }));
    try {
      const query = new URLSearchParams({ tenantId, workspaceId, status: "ALL" });
      const response = await fetch(`/api/platform/workspaces/EQUB/cycle-requests?${query}`, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(await readError(response));
      const data = await response.json() as { requests: CycleRequest[] };
      setCycleRequestsByWorkspace((prev) => ({ ...prev, [workspaceId]: data.requests }));
      return data.requests;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load cycle requests.");
      setCycleRequestsByWorkspace((prev) => ({ ...prev, [workspaceId]: "error" }));
      return undefined;
    }
  }

  function openWorkspace(workspace: Workspace) {
    setSelectedWorkspace(workspace);
    setApprovalPlanId("");
    setWorkspacePlanId(workspace.subscriptionPlan?.planId ?? "");
    if (product === "EQUB" && !workspace.registrationRequest) {
      setCyclesByTenant((prev) => ({ ...prev, [workspace.tenantId]: "loading" }));
      void reloadCycles(workspace.tenantId);
      void reloadCycleRequests(workspace.tenantId, workspace.id);
    }
  }

  function applyWorkspacePlan(workspace: Workspace, subscriptionPlan: NonNullable<Workspace["subscriptionPlan"]>) {
    setSelectedWorkspace((current) => current?.id === workspace.id && current.tenantId === workspace.tenantId
      ? { ...current, subscriptionPlan }
      : current);
    setDirectory((current) => ({
      ...current,
      workspaces: current.workspaces.map((item) => item.id === workspace.id && item.tenantId === workspace.tenantId
        ? { ...item, subscriptionPlan }
        : item),
    }));
  }
  /** The server reactivates an EDIR suspended only for a lapsed plan once it has a current plan again. */
  function markReactivated(workspace: Workspace) {
    const reactivate = (item: Workspace) => item.id === workspace.id && item.tenantId === workspace.tenantId
      ? { ...item, status: "ACTIVE", suspensionReason: undefined }
      : item;
    setSelectedWorkspace((current) => current ? reactivate(current) : current);
    setDirectory((current) => ({ ...current, workspaces: current.workspaces.map(reactivate) }));
  }
  async function renewWorkspacePlan(workspace: Workspace) {
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`/api/platform/workspaces/EDIR/workspaces/${encodeURIComponent(workspace.tenantId)}/${encodeURIComponent(workspace.id)}/subscription/renew`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}",
      });
      if (!response.ok) throw new Error(await readError(response));
      const result = await response.json() as { subscriptionPlan: NonNullable<Workspace["subscriptionPlan"]> };
      applyWorkspacePlan(workspace, result.subscriptionPlan);
      if (workspace.suspensionReason === "SUBSCRIPTION_LAPSED") markReactivated(workspace);
      setSuccess(`Plan renewed for ${workspace.name}${result.subscriptionPlan.expiresAt ? ` until ${formatDate(result.subscriptionPlan.expiresAt)}` : ""}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to renew the EDIR subscription plan.");
    } finally { setBusy(false); }
  }
  async function assignWorkspacePlan(workspace: Workspace) {
    if (!workspacePlanId) {
      setError("Choose an active monthly or yearly EDIR plan.");
      return;
    }
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`/api/platform/workspaces/EDIR/workspaces/${encodeURIComponent(workspace.tenantId)}/${encodeURIComponent(workspace.id)}/subscription`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId: workspacePlanId }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const result = await response.json() as { subscriptionPlan: NonNullable<Workspace["subscriptionPlan"]> };
      applyWorkspacePlan(workspace, result.subscriptionPlan);
      if (workspace.suspensionReason === "SUBSCRIPTION_LAPSED") markReactivated(workspace);
      setSuccess(`Subscription plan assigned to ${workspace.name}.`);
      setWorkspacePlanId(result.subscriptionPlan.planId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to assign the EDIR subscription plan.");
    } finally { setBusy(false); }
  }

  async function changeCycleStatus(tenantId: string, cycle: Cycle, status: "ACTIVE" | "SUSPENDED") {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/platform/workspaces/EQUB/tenants/${encodeURIComponent(tenantId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}/status`, {
        method: "PATCH", credentials: "same-origin", headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setSuccess(status === "SUSPENDED" ? `${cycle.name} suspended.` : `${cycle.name} resumed.`);
      await reloadCycles(tenantId);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to change the cycle status."); }
    finally { setBusy(false); }
  }

  async function reviewCycleRequest(request: CycleRequest, decision: "approve" | "reject", note?: string, planId?: string) {
    if (decision === "reject" && note === undefined) {
      setRejectCycleTarget(request);
      setReviewNote("");
      setConfirmationError("");
      return;
    }
    const reviewNote = note?.trim();
    if (decision === "reject" && !reviewNote) {
      setConfirmationError("Enter a reason for rejecting this request.");
      return;
    }
    if (decision === "approve" && !planId) {
      setError("Choose an active per-cycle subscription plan before approving this cycle.");
      return;
    }
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`/api/platform/workspaces/EQUB/cycle-requests/${encodeURIComponent(request.tenantId)}/${encodeURIComponent(request.id)}/${decision}`, {
        method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
        ...((decision === "approve" || reviewNote) ? { body: JSON.stringify(decision === "approve" ? { planId } : { reviewNote }) } : {}),
      });
      if (!response.ok) throw new Error(await readError(response));
      const result = await response.json() as { status?: string };
      const expectedStatus = decision === "approve" ? "APPROVED" : "REJECTED";
      if (result.status !== expectedStatus) throw new Error(`The request was not confirmed as ${expectedStatus.toLowerCase()}.`);
      setRejectCycleTarget(null);
      setSuccess(decision === "approve" ? "Cycle request approved. The new EQUB is ready for setup." : "Cycle request rejected.");
      await Promise.all([reloadCycles(request.tenantId), reloadCycleRequests(request.tenantId, request.workspaceId)]);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to review the cycle request."); }
    finally { setBusy(false); }
  }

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

  async function loadPlans() {
    setPlansLoading(true);
    setPlansError("");
    try {
      const response = await fetch("/api/platform/subscription-plans", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(await readError(response));
      const rows = await response.json() as SubscriptionPlan[];
      setPlans(rows.filter((plan) => plan.productCode === product && plan.status === "ACTIVE" && (product === "EQUB" ? plan.billingInterval === "PER_CYCLE" : plan.billingInterval === "MONTHLY" || plan.billingInterval === "YEARLY")));
    } catch (cause) {
      setPlansError(cause instanceof Error ? cause.message : "Unable to load subscription plans.");
      setPlans([]);
    } finally { setPlansLoading(false); }
  }

  useEffect(() => { void load(); void loadPlans(); }, [product]);

  function openCreate() {
    setCreateErrors({});
    setCreatePlanId("");
    setError(""); setDialogOpen(true);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!createPlanId) {
      setError("Choose an active subscription plan before creating this organization.");
      form.querySelector<HTMLElement>("#platform-create-subscription-plan")?.focus();
      return;
    }
    const invalid = workspaceFormErrors(product, workspaceFormValues(new FormData(form)));
    setCreateErrors(invalid);
    if (Object.keys(invalid).length) {
      form.querySelector<HTMLElement>(`[name="${Object.keys(invalid)[0]}"]`)?.focus();
      return;
    }
    const setup = { ...workspaceFormPayload(new FormData(form)), planId: createPlanId };
    setBusy(true); setError(""); setSuccess("");
    try {
      const response = await fetch(`/api/platform/workspaces/${product}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(setup),
      });
      if (!response.ok) throw new Error(await readError(response));
      const created = await response.json() as { administratorPhone?: string; name?: string };
      setDialogOpen(false);
      setSuccess(`${created.name ?? product} created. The ${contactRole.toLowerCase()} can open Sign in → Set up your password with OTP and use ${created.administratorPhone ?? "their registered phone number"}.`);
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
    if (!approvalPlanId) { setError("Choose an active subscription plan before approving this registration."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/platform/workspaces/${product}/registrations/${request.id}/approve`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId: approvalPlanId }),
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

  async function confirmDeleteSelected() {
    if (!deleteTarget) return;
    await deleteSelected(deleteTarget);
    setDeleteTarget(null);
  }

  async function confirmCycleRejection() {
    if (!rejectCycleTarget) return;
    const note = reviewNote.trim();
    if (!note) {
      setConfirmationError("Enter a reason for rejecting this request.");
      return;
    }
    await reviewCycleRequest(rejectCycleTarget, "reject", note);
  }

  const canCreate = true;
  const tableRows: Workspace[] = [
    ...directory.workspaces,
    ...directory.registrationRequests.map((request) => ({
      id: request.id, tenantId: "", tenantName: "", name: request.name, status: request.status,
      createdAt: request.submittedAt, description: request.description,
      administratorPhone: request.administratorPhone,
      registrationRequest: true,
    })),
  ];
  const matchingWorkspaces = tableRows.filter((workspace) => {
    const query = search.trim().toLocaleLowerCase();
    const matchesSearch = !query || workspace.name.toLocaleLowerCase().includes(query) || workspace.administratorPhone?.includes(query);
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
  const selectedCycles = selectedWorkspace ? cyclesByTenant[selectedWorkspace.tenantId] : undefined;
  const selectedCycleRequests = selectedWorkspace ? cycleRequestsByWorkspace[selectedWorkspace.id] : undefined;
  const workspaceCycles = Array.isArray(selectedCycles)
    ? selectedCycles.filter((cycle) => cycle.equbWorkspaceId === selectedWorkspace?.id)
    : [];
  const workspaceCycleRequests = Array.isArray(selectedCycleRequests) ? selectedCycleRequests : [];
  const unlinkedCycleRequests = workspaceCycleRequests.filter((request) =>
    !request.createdCycleId || !workspaceCycles.some((cycle) => cycle.equbCycleId === request.createdCycleId),
  );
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
                <thead><tr><th scope="col">{product} name</th><th scope="col">{contactRole} phone</th><th scope="col">Code</th><th scope="col">Status</th><th scope="col">Submitted / created</th></tr></thead>
                <tbody>{visibleWorkspaces.map((workspace) => (
                  <tr
                    key={`${workspace.registrationRequest ? "request" : workspace.tenantId}:${workspace.id}`}
                    className="platform-workspace-row"
                    tabIndex={0}
                    aria-label={`View ${workspace.name} details`}
                    onClick={() => openWorkspace(workspace)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openWorkspace(workspace);
                      }
                    }}
                  >
                    <td><strong>{workspace.name}</strong></td>
                    <td>{workspace.administratorPhone ?? "Not provided"}</td>
                    <td>{workspace.organizationCode ?? (workspace.registrationRequest ? "Awaiting approval" : "-")}</td>
                    <td><StatusBadge status={workspace.status} /></td>
                    <td>{formatDate(workspace.createdAt)}</td>
                  </tr>
                ))}</tbody>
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
            <Field id="platform-create-subscription-plan" label={`Subscription plan · ${product === "EDIR" ? "monthly or yearly" : "per cycle"}`} required>
              <Select id="platform-create-subscription-plan" value={createPlanId} onChange={(event) => setCreatePlanId(event.target.value)} disabled={plansLoading || plans.length === 0} required>
                <option value="">Choose a plan</option>
                {plans.map((plan) => <option key={plan.planId} value={plan.planId}>{plan.tierName ?? plan.name} · {plan.billingInterval === "PER_CYCLE" ? "Per cycle" : plan.billingInterval.toLowerCase()} · ETB {Number(plan.priceEtb).toLocaleString()}</option>)}
              </Select>
            </Field>
            {plansError ? <p className="ui-form-error" role="alert">Plans could not be loaded. {plansError}</p> : plansLoading ? <p className="ui-muted">Loading active plans...</p> : plans.length === 0 ? <p className="ui-muted">No active {product} plans are available. Create or activate a plan before creating this organization.</p> : <p className="ui-muted">{product === "EQUB" ? "The per-cycle plan will be assigned to Cycle 1. Each later cycle can receive its own plan." : "The selected monthly or yearly plan will be assigned to this EDIR workspace."}</p>}
            <div className="ui-dialog-footer"><Button type="submit" disabled={busy || plansLoading || plans.length === 0 || !createPlanId}>{busy ? "Creating..." : `Create ${product}`}</Button></div>
          </fieldset>
        </form>
      </Dialog>}
      {selectedWorkspace && <Dialog
        title={selectedWorkspace.name}
        description={selectedWorkspace.registrationRequest ? `${product} registration request` : `${product} details`}
        busy={busy}
        placement="right"
        size={product === "EQUB" && !selectedWorkspace.registrationRequest ? "wide" : "default"}
        onClose={() => setSelectedWorkspace(null)}
      >
        {error && <Notice tone="error">{error}</Notice>}
        {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
        <dl className="ui-config-grid platform-workspace-details">
          <div><dt>{product} name</dt><dd>{selectedWorkspace.name}</dd></div>
          <div><dt>Code</dt><dd>{selectedWorkspace.organizationCode ?? (selectedWorkspace.registrationRequest ? "Assigned on approval" : "-")}</dd></div>
          <div><dt>{contactRole} phone</dt><dd>{selectedWorkspace.administratorPhone ?? "Not provided"}</dd></div>
          <div><dt>Status</dt><dd><StatusBadge status={selectedWorkspace.status} />{selectedWorkspace.suspensionReason === "SUBSCRIPTION_LAPSED" && <small> Subscription not renewed · renewing reactivates it</small>}</dd></div>
          <div><dt>{selectedWorkspace.registrationRequest ? "Submitted" : "Created"}</dt><dd>{formatDate(selectedWorkspace.createdAt)}</dd></div>
          <div className="platform-workspace-detail-description"><dt>Description</dt><dd>{selectedWorkspace.description || "No description provided."}</dd></div>
          {!selectedWorkspace.registrationRequest && product === "EDIR" && <div><dt>Subscription plan</dt><dd>{selectedWorkspace.subscriptionPlan ? `${selectedWorkspace.subscriptionPlan.tierName ?? selectedWorkspace.subscriptionPlan.name} · ${selectedWorkspace.subscriptionPlan.billingInterval.toLowerCase()} · ETB ${Number(selectedWorkspace.subscriptionPlan.priceEtb).toLocaleString()}` : "No plan assigned"}</dd></div>}
          {!selectedWorkspace.registrationRequest && product === "EDIR" && selectedWorkspace.subscriptionPlan?.expiresAt && <div><dt>{new Date(selectedWorkspace.subscriptionPlan.expiresAt) <= new Date() ? "Plan expired" : "Plan period ends"}</dt><dd>{formatDate(selectedWorkspace.subscriptionPlan.expiresAt)}{new Date(selectedWorkspace.subscriptionPlan.expiresAt) <= new Date() ? " · read-only until renewed" : ""}</dd></div>}
        </dl>
        {!selectedWorkspace.registrationRequest && product === "EDIR" && <section className="platform-registration-plan-assignment" aria-label="EDIR subscription plan">
          <Field id="platform-workspace-subscription-plan" label="Assign or change EDIR plan" required>
            <Select id="platform-workspace-subscription-plan" value={workspacePlanId} onChange={(event) => setWorkspacePlanId(event.target.value)} disabled={busy || plansLoading || plans.length === 0} required>
              <option value="">Choose monthly or yearly plan</option>
              {plans.map((plan) => <option key={plan.planId} value={plan.planId}>{plan.tierName ?? plan.name} · {plan.billingInterval.toLowerCase()} · ETB {Number(plan.priceEtb).toLocaleString()}</option>)}
            </Select>
          </Field>
          {plansError ? <p className="ui-form-error" role="alert">Plans could not be loaded. {plansError}</p> : plansLoading ? <p className="ui-muted">Loading active EDIR plans...</p> : plans.length === 0 ? <p className="ui-muted">No active monthly or yearly EDIR plans are available.</p> : null}
          <div className="ui-dialog-footer">{selectedWorkspace.subscriptionPlan && <Button type="button" variant="secondary" disabled={busy} onClick={() => void renewWorkspacePlan(selectedWorkspace)}>{busy ? "Saving..." : "Renew current plan"}</Button>}<Button type="button" disabled={busy || plansLoading || plans.length === 0 || !workspacePlanId || workspacePlanId === selectedWorkspace.subscriptionPlan?.planId} onClick={() => void assignWorkspacePlan(selectedWorkspace)}>{busy ? "Saving..." : selectedWorkspace.subscriptionPlan ? "Change plan" : "Assign plan"}</Button></div>
        </section>}
        {selectedWorkspace.registrationRequest && <section className="platform-registration-plan-assignment">
          <Field id="platform-registration-plan" label={`Subscription plan · ${product === "EDIR" ? "monthly or yearly" : "per cycle"}`} required>
            <Select id="platform-registration-plan" value={approvalPlanId} onChange={(event) => setApprovalPlanId(event.target.value)} disabled={busy || plansLoading || plans.length === 0} required>
              <option value="">Choose a plan</option>
              {plans.map((plan) => <option key={plan.planId} value={plan.planId}>{plan.tierName ?? plan.name} · {plan.billingInterval === "PER_CYCLE" ? "Per cycle" : plan.billingInterval.toLowerCase()} · ETB {Number(plan.priceEtb).toLocaleString()}</option>)}
            </Select>
          </Field>
          {plansError ? <p className="ui-form-error" role="alert">{plansError}</p> : plansLoading ? <p className="ui-muted">Loading active plans...</p> : plans.length === 0 ? <p className="ui-muted">No active {product} plans are available. Create or activate a plan before approving this request.</p> : <p className="ui-muted">{product === "EQUB" ? "This plan will be assigned to Cycle 1. Assign another per-cycle plan when approving each later cycle." : "This plan will be assigned to the EDIR workspace."}</p>}
        </section>}
        {product === "EQUB" && !selectedWorkspace.registrationRequest && <section className="platform-equb-details" aria-label="EQUB management">
          <h3>EQUBs and cycle requests</h3>
          {plansError ? <p className="ui-form-error" role="alert">Per-cycle plans could not be loaded. {plansError}</p> : !plansLoading && plans.length === 0 ? <p className="ui-muted">No active EQUB per-cycle plans are available. Create or activate a plan before approving a cycle request.</p> : null}
          {selectedCycles === "loading" || !selectedCycles || selectedCycleRequests === "loading" || !selectedCycleRequests
            ? <LoadingState label="Loading EQUB and request details..." />
            : selectedCycles === "error" || selectedCycleRequests === "error"
              ? <p className="ui-muted">
                EQUB and request details could not be loaded. {selectedCycles === "error" && <button type="button" className="platform-inline-retry" onClick={() => void reloadCycles(selectedWorkspace.tenantId)}>Retry EQUBs</button>} {selectedCycleRequests === "error" && <button type="button" className="platform-inline-retry" onClick={() => void reloadCycleRequests(selectedWorkspace.tenantId, selectedWorkspace.id)}>Retry requests</button>}
              </p>
              : !workspaceCycles.length && !workspaceCycleRequests.length
                ? <p className="ui-muted">No EQUBs or cycle requests.</p>
                : <div className="platform-details-table-scroll"><DataTable caption={`${selectedWorkspace.name} EQUBs and cycle requests`}>
                  <thead><tr><th>EQUB / request</th><th>EQUB status</th><th>Finished rounds</th><th>Collecting now</th><th>Subscription plan</th><th>Request status</th><th>Requested</th><th>Review note</th><th>Action</th></tr></thead>
                  <tbody>
                    {workspaceCycles.map((cycle) => {
                      const request = workspaceCycleRequests.find((item) => item.createdCycleId === cycle.equbCycleId);
                      return <tr key={`cycle-${cycle.equbCycleId}`}>
                        <td><strong>{cycle.name}</strong><br /><span className="ui-muted">Created {formatDate(cycle.createdAt)}</span></td>
                        <td><StatusBadge status={cycle.lifecycleStatus} /></td>
                        <td>{cycle.finishedRounds} of {cycle.collectionRoundsTotal}</td>
                        <td>{cycle.collectionRoundsTotal === 0 ? "Not started" : cycle.currentCollectionRound ? `Round ${cycle.currentCollectionRound}` : "Complete"}</td>
                        <td>{cycle.subscriptionPlanName ? `${cycle.subscriptionTierName ?? cycle.subscriptionPlanName} · ETB ${Number(cycle.priceEtb).toLocaleString()}` : "No plan assigned"}</td>
                        <td>{request ? <StatusBadge status={request.status} /> : "-"}</td>
                        <td>{request ? formatDate(request.requestedAt) : "-"}</td>
                        <td>{request?.reviewNote ?? "-"}</td>
                        <td>{cycle.lifecycleStatus === "ACTIVE" ? <Button type="button" variant="secondary" disabled={busy} onClick={() => void changeCycleStatus(selectedWorkspace.tenantId, cycle, "SUSPENDED")}>Suspend</Button> : cycle.lifecycleStatus === "SUSPENDED" ? <Button type="button" disabled={busy} onClick={() => void changeCycleStatus(selectedWorkspace.tenantId, cycle, "ACTIVE")}>Resume</Button> : "-"}</td>
                      </tr>;
                    })}
                    {unlinkedCycleRequests.map((request) => {
                      const predecessor = workspaceCycles.find((cycle) => cycle.equbCycleId === request.predecessorCycleId);
                      return <tr key={`request-${request.id}`}>
                        <td><strong>Cycle request</strong><br /><span className="ui-muted">{predecessor ? `After ${predecessor.name}` : request.predecessorCycleId ? "After previous EQUB" : "First EQUB"}</span></td>
                        <td>-</td><td>-</td><td>-</td><td>-</td>
                        <td><StatusBadge status={request.status} /></td>
                        <td>{formatDate(request.requestedAt)}</td>
                        <td>{request.reviewNote ?? "-"}</td>
                        <td>{request.status === "PENDING" ? <span className="platform-request-actions"><Select aria-label={`Subscription plan for ${request.workspaceName} ${predecessor?.name ?? "new cycle"}`} value={cyclePlanByRequest[request.id] ?? ""} onChange={(event) => setCyclePlanByRequest((current) => ({ ...current, [request.id]: event.target.value }))} disabled={busy || plansLoading || plans.length === 0}><option value="">Choose per-cycle plan</option>{plans.map((plan) => <option key={plan.planId} value={plan.planId}>{plan.tierName ?? plan.name} · ETB {Number(plan.priceEtb).toLocaleString()}</option>)}</Select><Button type="button" disabled={busy || !cyclePlanByRequest[request.id]} onClick={() => void reviewCycleRequest(request, "approve", undefined, cyclePlanByRequest[request.id])}>Approve</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => void reviewCycleRequest(request, "reject")}>Reject</Button></span> : "-"}</td>
                      </tr>;
                    })}
                  </tbody>
                </DataTable></div>}
        </section>}
        <div className="ui-dialog-footer platform-workspace-actions">
          {selectedWorkspace.registrationRequest ? <>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setDeleteTarget(selectedWorkspace)}>Delete request</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => void changeRegistrationStatus(selectedWorkspace, "REJECTED")}>Reject</Button>
            <Button type="button" disabled={busy} onClick={() => void approveRegistrationRequest(selectedWorkspace)}>{busy ? "Approving..." : `Approve ${product}`}</Button>
          </> : <>
            <Button type="button" variant="ghost" disabled={busy || selectedWorkspace.status === "DECOMMISSIONED"} onClick={() => setDeleteTarget(selectedWorkspace)}>Delete</Button>
            {selectedWorkspace.status !== "DECOMMISSIONED" && <Button type="button" variant="secondary" disabled={busy || selectedWorkspace.status === "SETUP"} onClick={() => void changeWorkspaceStatus(selectedWorkspace, selectedWorkspace.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED")}>
              {selectedWorkspace.status === "SUSPENDED" ? `Activate ${product}` : `Suspend ${product}`}
            </Button>}
            {selectedWorkspace.status === "SETUP" && <Button type="button" disabled={busy} onClick={() => void changeWorkspaceStatus(selectedWorkspace, "ACTIVE")}>Activate {product}</Button>}
          </>}
        </div>
      </Dialog>}
      {deleteTarget && <ConfirmationDialog
        title={deleteTarget.registrationRequest ? `Delete pending ${product} request?` : `Remove ${product}?`}
        description={deleteTarget.registrationRequest
          ? `Delete the pending ${product} registration for ${deleteTarget.name}? This cannot be undone.`
          : `Remove ${deleteTarget.name} permanently from the ${product} directory? It will disappear from this list and access will be blocked. Records remain archived for audit.`}
        confirmLabel={deleteTarget.registrationRequest ? "Delete request" : `Remove ${product}`}
        confirmVariant="danger"
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDeleteSelected()}
      />}
      {rejectCycleTarget && <ConfirmationDialog
        title="Reject cycle request?"
        description={`Reject the new EQUB request for ${rejectCycleTarget.workspaceName}?`}
        confirmLabel="Reject request"
        confirmVariant="danger"
        busy={busy}
        onCancel={() => setRejectCycleTarget(null)}
        onConfirm={() => void confirmCycleRejection()}
      >
        <Field id="cycle-request-review-note" label="Reason for rejection">
          <Input
            id="cycle-request-review-note"
            value={reviewNote}
            maxLength={1000}
            required
            autoFocus
            disabled={busy}
            onChange={event => { setReviewNote(event.target.value); setConfirmationError(""); }}
          />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        {confirmationError && <Notice tone="error">{confirmationError}</Notice>}
      </ConfirmationDialog>}
      <style jsx>{`
        .platform-equb-details { margin: 1.5rem 0; }
        .platform-equb-details h3 { margin: 1.25rem 0 0.6rem; font-size: 1rem; }
        .platform-details-table-scroll { max-width: 100%; overflow-x: auto; }
        .platform-details-table-scroll :global(table) { min-width: 900px; }
        .platform-details-table-scroll :global(thead th) {
          background: var(--ui-selected);
          color: var(--ui-ink);
          font-weight: 700;
          border-bottom: 2px solid var(--ui-primary);
        }
        .platform-details-table-scroll :global(tbody td) { color: var(--ui-ink); }
        .platform-request-actions { display: inline-flex; gap: 0.4rem; }
        .platform-inline-retry { border: 0; padding: 0; background: none; color: var(--ui-link, #2563eb); text-decoration: underline; cursor: pointer; font: inherit; }
      `}</style>
    </div>
  );
}
