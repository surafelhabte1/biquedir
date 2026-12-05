"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Button,
  DataTable,
  DirectoryTable,
  DirectoryToolbar,
  EmptyState,
  LoadingState,
  Notice,
  StatusBadge,
  WorkspaceSetupFields,
  ConfirmationDialog,
  Field,
  Input,
  Select,
} from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatEthiopian } from "../../i18n/ethiopian";
import {
  workspaceFormErrors,
  workspaceFormPayload,
  workspaceFormValues,
} from "../../lib/workspace-form";
import { useT } from "../../i18n/client";
import { paymentMethodLabel } from "../../lib/payment-methods";

type Product = "EDIR" | "EQUB";
type CycleInstallment = {
  installmentId: string;
  subscriptionId: string;
  installmentNo: number;
  amountEtb: string;
  dueAfterRound: number;
  dueAt: string | null;
  status: "SCHEDULED" | "DUE" | "SUBMITTED" | "REJECTED" | "PAID";
  paidAt: string | null;
  paymentReference: string | null;
  notes: string | null;
  paymentMethod: string | null;
  paymentDate: string | null;
  evidenceFileId: string | null;
  submittedAt: string | null;
  submittedByUserId: string | null;
  submittedByName?: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
};
type Cycle = {
  equbCycleId: string;
  name: string;
  lifecycleStatus: string;
  equbWorkspaceId: string;
  workspaceName: string;
  startsOn: string | null;
  endsOn: string | null;
  createdAt: string;
  contributionAmount: string | null;
  maximumPositions: number | null;
  activePositions: number;
  participantCount: number;
  chairpersonName: string | null;
  chairpersonPhone: string | null;
  finishedRounds: number;
  collectionRoundsTotal: number;
  currentCollectionRound: number | null;
  subscriptionId?: string | null;
  subscriptionPlanName?: string | null;
  subscriptionTierName?: string | null;
  billingInterval?: string | null;
  billingMode?: "PER_CYCLE" | "PER_ROUND" | null;
  priceEtb?: string | null;
  installments?: CycleInstallment[];
};
type CycleRequest = {
  id: string;
  tenantId: string;
  tenantName: string;
  workspaceId: string;
  workspaceName: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  requestedAt: string;
  reviewedAt?: string;
  reviewNote?: string;
  predecessorCycleId?: string;
  createdCycleId?: string;
};
type Tenant = {
  tenantId: string;
  name: string;
  tenantCode: string;
  canCreate: boolean;
};
type Workspace = {
  id: string;
  tenantId: string;
  tenantName: string;
  organizationCode?: string;
  name: string;
  status: string;
  createdAt: string;
  description?: string;
  administratorPhone?: string;
  registrationRequest?: boolean;
  suspensionReason?: "SUBSCRIPTION_LAPSED";
  subscriptionPlan?: {
    planId: string;
    name: string;
    tierName: string | null;
    billingInterval: string;
    priceEtb: string;
    startedAt?: string;
    expiresAt?: string | null;
  };
};
type RegistrationRequest = {
  id: string;
  name: string;
  description?: string;
  administratorPhone: string;
  status: "PENDING";
  submittedAt: string;
};
type SubscriptionPlan = {
  planId: string;
  productCode: Product;
  tierName: string | null;
  name: string;
  billingInterval: "MONTHLY" | "YEARLY" | "PER_CYCLE";
  priceEtb: string;
  status: "ACTIVE" | "ARCHIVED";
};
type Directory = {
  tenants: Tenant[];
  workspaces: Workspace[];
  registrationRequests: RegistrationRequest[];
};
type InstallmentReviewFocus = {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  installmentId: string;
};

function parseDirectory(value: unknown): Directory {
  if (!value || typeof value !== "object")
    throw new Error("The platform directory response is invalid.");
  const directory = value as Partial<Directory>;
  return {
    tenants: Array.isArray(directory.tenants) ? directory.tenants : [],
    workspaces: Array.isArray(directory.workspaces)
      ? directory.workspaces.filter(
          (workspace) => workspace.status !== "DECOMMISSIONED",
        )
      : [],
    registrationRequests: Array.isArray(directory.registrationRequests)
      ? directory.registrationRequests
      : [],
  };
}

async function readError(response: Response) {
  const payload = (await response.json().catch(() => null)) as {
    message?: string;
  } | null;
  if (response.status === 401) return "Your session has ended. Sign in again.";
  if (response.status === 403)
    return payload?.message ?? "You don't have platform administration access.";
  return (
    payload?.message ?? "The request couldn't be completed. Please try again."
  );
}

export function PlatformWorkspaceManager({ product }: { product: Product }) {
  const t = useT();
  const formatDate = (value: string) => formatEthiopian(value, t.locale);
  const contactRole = "Secretary";
  const [directory, setDirectory] = useState<Directory>({
    tenants: [],
    workspaces: [],
    registrationRequests: [],
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedWorkspace, setSelectedWorkspace] = useState<Workspace | null>(
    null,
  );
  const [installmentReviewFocus, setInstallmentReviewFocus] =
    useState<InstallmentReviewFocus | null>(null);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [plansError, setPlansError] = useState("");
  const [createPlanId, setCreatePlanId] = useState("");
  const [createBillingMode, setCreateBillingMode] = useState<
    "PER_CYCLE" | "PER_ROUND"
  >("PER_CYCLE");
  const [approvalPlanId, setApprovalPlanId] = useState("");
  const [approvalBillingMode, setApprovalBillingMode] = useState<
    "PER_CYCLE" | "PER_ROUND"
  >("PER_CYCLE");
  const [workspacePlanId, setWorkspacePlanId] = useState("");
  const [cyclePlanByRequest, setCyclePlanByRequest] = useState<
    Record<string, string>
  >({});
  const [cycleBillingByRequest, setCycleBillingByRequest] = useState<
    Record<string, "PER_CYCLE" | "PER_ROUND">
  >({});
  const [expandedCycleId, setExpandedCycleId] = useState<string | null>(null);
  const [autoExpandedWorkspaceId, setAutoExpandedWorkspaceId] = useState<
    string | null
  >(null);
  const [deleteTarget, setDeleteTarget] = useState<Workspace | null>(null);
  const [rejectCycleTarget, setRejectCycleTarget] =
    useState<CycleRequest | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [confirmationError, setConfirmationError] = useState("");
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [tenantFilter, setTenantFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [cyclesByTenant, setCyclesByTenant] = useState<
    Record<string, Cycle[] | "loading" | "error">
  >({});
  const [cycleRequestsByWorkspace, setCycleRequestsByWorkspace] = useState<
    Record<string, CycleRequest[] | "loading" | "error">
  >({});

  async function reloadCycles(tenantId: string) {
    try {
      const response = await fetch(
        `/api/platform/workspaces/EQUB/tenants/${encodeURIComponent(tenantId)}/cycles`,
        { credentials: "same-origin", cache: "no-store" },
      );
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as { cycles: Cycle[] };
      setCyclesByTenant((prev) => ({ ...prev, [tenantId]: data.cycles }));
      return data.cycles;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load cycles.",
      );
      setCyclesByTenant((prev) => ({ ...prev, [tenantId]: "error" }));
      return undefined;
    }
  }

  async function reloadCycleRequests(tenantId: string, workspaceId: string) {
    setCycleRequestsByWorkspace((prev) => ({
      ...prev,
      [workspaceId]: "loading",
    }));
    try {
      const query = new URLSearchParams({
        tenantId,
        workspaceId,
        status: "ALL",
      });
      const response = await fetch(
        `/api/platform/workspaces/EQUB/cycle-requests?${query}`,
        { credentials: "same-origin", cache: "no-store" },
      );
      if (!response.ok) throw new Error(await readError(response));
      const data = (await response.json()) as { requests: CycleRequest[] };
      setCycleRequestsByWorkspace((prev) => ({
        ...prev,
        [workspaceId]: data.requests,
      }));
      return data.requests;
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to load cycle requests.",
      );
      setCycleRequestsByWorkspace((prev) => ({
        ...prev,
        [workspaceId]: "error",
      }));
      return undefined;
    }
  }

  function openWorkspace(workspace: Workspace) {
    setSelectedWorkspace(workspace);
    setApprovalPlanId("");
    setApprovalBillingMode("PER_CYCLE");
    setExpandedCycleId(null);
    setAutoExpandedWorkspaceId(null);
    setWorkspacePlanId(workspace.subscriptionPlan?.planId ?? "");
    if (product === "EQUB" && !workspace.registrationRequest) {
      setCyclesByTenant((prev) => ({
        ...prev,
        [workspace.tenantId]: "loading",
      }));
      void reloadCycles(workspace.tenantId);
      void reloadCycleRequests(workspace.tenantId, workspace.id);
    }
  }

  function applyWorkspacePlan(
    workspace: Workspace,
    subscriptionPlan: NonNullable<Workspace["subscriptionPlan"]>,
  ) {
    setSelectedWorkspace((current) =>
      current?.id === workspace.id && current.tenantId === workspace.tenantId
        ? { ...current, subscriptionPlan }
        : current,
    );
    setDirectory((current) => ({
      ...current,
      workspaces: current.workspaces.map((item) =>
        item.id === workspace.id && item.tenantId === workspace.tenantId
          ? { ...item, subscriptionPlan }
          : item,
      ),
    }));
  }
  /** The server reactivates an EDIR suspended only for a lapsed plan once it has a current plan again. */
  function markReactivated(workspace: Workspace) {
    const reactivate = (item: Workspace) =>
      item.id === workspace.id && item.tenantId === workspace.tenantId
        ? { ...item, status: "ACTIVE", suspensionReason: undefined }
        : item;
    setSelectedWorkspace((current) =>
      current ? reactivate(current) : current,
    );
    setDirectory((current) => ({
      ...current,
      workspaces: current.workspaces.map(reactivate),
    }));
  }
  async function renewWorkspacePlan(workspace: Workspace) {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(
        `/api/platform/workspaces/EDIR/workspaces/${encodeURIComponent(workspace.tenantId)}/${encodeURIComponent(workspace.id)}/subscription/renew`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: "{}",
        },
      );
      if (!response.ok) throw new Error(await readError(response));
      const result = (await response.json()) as {
        subscriptionPlan: NonNullable<Workspace["subscriptionPlan"]>;
      };
      applyWorkspacePlan(workspace, result.subscriptionPlan);
      if (workspace.suspensionReason === "SUBSCRIPTION_LAPSED")
        markReactivated(workspace);
      setSuccess(
        `Plan renewed for ${workspace.name}${result.subscriptionPlan.expiresAt ? ` until ${formatDate(result.subscriptionPlan.expiresAt)}` : ""}.`,
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to renew the EDIR subscription plan.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function assignWorkspacePlan(workspace: Workspace) {
    if (!workspacePlanId) {
      setError("Choose an active monthly or yearly EDIR plan.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(
        `/api/platform/workspaces/EDIR/workspaces/${encodeURIComponent(workspace.tenantId)}/${encodeURIComponent(workspace.id)}/subscription`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ planId: workspacePlanId }),
        },
      );
      if (!response.ok) throw new Error(await readError(response));
      const result = (await response.json()) as {
        subscriptionPlan: NonNullable<Workspace["subscriptionPlan"]>;
      };
      applyWorkspacePlan(workspace, result.subscriptionPlan);
      if (workspace.suspensionReason === "SUBSCRIPTION_LAPSED")
        markReactivated(workspace);
      setSuccess(`Subscription plan assigned to ${workspace.name}.`);
      setWorkspacePlanId(result.subscriptionPlan.planId);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to assign the EDIR subscription plan.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function reviewCycleInstallment(
    cycle: Cycle,
    installment: CycleInstallment,
    decision: "APPROVE" | "REJECT",
  ) {
    if (!cycle.subscriptionId) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(
        `/api/platform/workspaces/EQUB/subscriptions/${encodeURIComponent(cycle.subscriptionId)}/installments/${encodeURIComponent(installment.installmentId)}/review`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ decision, reviewNote: "" }),
        },
      );
      if (!response.ok) throw new Error(await readError(response));
      setSuccess(
        `Payment ${installment.installmentNo} ${decision === "APPROVE" ? "approved" : "rejected"} for ${cycle.name}.`,
      );
      if (selectedWorkspace) await reloadCycles(selectedWorkspace.tenantId);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to review this plan payment.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function changeCycleBillingMode(
    cycle: Cycle,
    billingMode: "PER_CYCLE" | "PER_ROUND",
  ) {
    if (!cycle.subscriptionId || !selectedWorkspace) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(
        `/api/platform/workspaces/EQUB/subscriptions/${encodeURIComponent(cycle.subscriptionId)}/billing-mode`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ billingMode }),
        },
      );
      if (!response.ok) throw new Error(await readError(response));
      setSuccess(
        `Billing changed to ${billingMode === "PER_ROUND" ? "per round" : "per cycle"} for ${cycle.name}.`,
      );
      await reloadCycles(selectedWorkspace.tenantId);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to change cycle billing.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function reviewCycleRequest(
    request: CycleRequest,
    decision: "approve" | "reject",
    note?: string,
    planId?: string,
    billingMode: "PER_CYCLE" | "PER_ROUND" = "PER_CYCLE",
  ) {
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
      setError(
        "Choose an active subscription plan before approving this cycle.",
      );
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(
        `/api/platform/workspaces/EQUB/cycle-requests/${encodeURIComponent(request.tenantId)}/${encodeURIComponent(request.id)}/${decision}`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          ...(decision === "approve" || reviewNote
            ? {
                body: JSON.stringify(
                  decision === "approve"
                    ? { planId, billingMode }
                    : { reviewNote },
                ),
              }
            : {}),
        },
      );
      if (!response.ok) throw new Error(await readError(response));
      const result = (await response.json()) as { status?: string };
      const expectedStatus = decision === "approve" ? "APPROVED" : "REJECTED";
      if (result.status !== expectedStatus)
        throw new Error(
          `The request was not confirmed as ${expectedStatus.toLowerCase()}.`,
        );
      setRejectCycleTarget(null);
      if (decision === "approve") setExpandedCycleId(null);
      setSuccess(
        decision === "approve"
          ? "Cycle request approved. The new EQUB is ready for setup."
          : "Cycle request rejected.",
      );
      const [cycles, requests] = await Promise.all([
        reloadCycles(request.tenantId),
        reloadCycleRequests(request.tenantId, request.workspaceId),
      ]);
      if (decision === "approve") {
        const createdCycleId = requests?.find(
          (item) => item.id === request.id,
        )?.createdCycleId;
        if (
          createdCycleId &&
          cycles?.some((cycle) => cycle.equbCycleId === createdCycleId)
        )
          setExpandedCycleId(createdCycleId);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to review the cycle request.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/platform/workspaces/${product}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error(await readError(response));
      setDirectory(parseDirectory(await response.json()));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to load the workspace directory.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadPlans() {
    setPlansLoading(true);
    setPlansError("");
    try {
      const response = await fetch("/api/platform/subscription-plans", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error(await readError(response));
      const rows = (await response.json()) as SubscriptionPlan[];
      setPlans(
        rows.filter(
          (plan) =>
            plan.productCode === product &&
            plan.status === "ACTIVE" &&
            (product === "EQUB"
              ? plan.billingInterval === "PER_CYCLE"
              : plan.billingInterval === "MONTHLY" ||
                plan.billingInterval === "YEARLY"),
        ),
      );
    } catch (cause) {
      setPlansError(
        cause instanceof Error
          ? cause.message
          : "Unable to load subscription plans.",
      );
      setPlans([]);
    } finally {
      setPlansLoading(false);
    }
  }

  useEffect(() => {
    void load();
    void loadPlans();
  }, [product]);

  useEffect(() => {
    if (product !== "EQUB") return;
    const query = new URLSearchParams(window.location.search);
    const tenantId = query.get("focusTenantId");
    const workspaceId = query.get("focusWorkspaceId");
    const cycleId = query.get("focusCycleId");
    const installmentId = query.get("focusInstallmentId");
    if (tenantId && workspaceId && cycleId && installmentId) {
      setInstallmentReviewFocus({
        tenantId,
        workspaceId,
        cycleId,
        installmentId,
      });
    }
  }, [product]);

  useEffect(() => {
    if (!installmentReviewFocus || product !== "EQUB") return;
    const focus = installmentReviewFocus;
    const workspace = directory.workspaces.find(
      (item) =>
        item.tenantId === focus.tenantId && item.id === focus.workspaceId,
    );
    if (!workspace) return;
    if (
      !selectedWorkspace ||
      selectedWorkspace.tenantId !== focus.tenantId ||
      selectedWorkspace.id !== focus.workspaceId
    ) {
      openWorkspace(workspace);
      return;
    }
    const loadedCycles = cyclesByTenant[focus.tenantId];
    if (!Array.isArray(loadedCycles)) return;
    const cycle = loadedCycles.find(
      (item) =>
        item.equbCycleId === focus.cycleId &&
        item.installments?.some(
          (payment) => payment.installmentId === focus.installmentId,
        ),
    );
    if (cycle) setExpandedCycleId(cycle.equbCycleId);
  }, [
    product,
    installmentReviewFocus,
    directory.workspaces,
    selectedWorkspace,
    cyclesByTenant,
  ]);

  useEffect(() => {
    if (
      !installmentReviewFocus ||
      expandedCycleId !== installmentReviewFocus.cycleId
    )
      return;
    const focusId = `platform-installment-${installmentReviewFocus.installmentId}`;
    const timer = window.setTimeout(() => {
      document
        .getElementById(focusId)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
    return () => window.clearTimeout(timer);
  }, [installmentReviewFocus, expandedCycleId, cyclesByTenant]);

  function openCreate() {
    setCreateErrors({});
    setCreatePlanId("");
    setCreateBillingMode("PER_CYCLE");
    setError("");
    setDialogOpen(true);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!createPlanId) {
      setError(
        "Choose an active subscription plan before creating this organization.",
      );
      form
        .querySelector<HTMLElement>("#platform-create-subscription-plan")
        ?.focus();
      return;
    }
    const invalid = workspaceFormErrors(
      product,
      workspaceFormValues(new FormData(form)),
    );
    setCreateErrors(invalid);
    if (Object.keys(invalid).length) {
      form
        .querySelector<HTMLElement>(`[name="${Object.keys(invalid)[0]}"]`)
        ?.focus();
      return;
    }
    const setup = {
      ...workspaceFormPayload(new FormData(form)),
      planId: createPlanId,
      billingMode: product === "EQUB" ? createBillingMode : "PER_CYCLE",
    };
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/platform/workspaces/${product}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(setup),
      });
      if (!response.ok) throw new Error(await readError(response));
      const created = (await response.json()) as {
        administratorPhone?: string;
        name?: string;
      };
      setDialogOpen(false);
      setSuccess(
        `${created.name ?? product} created. The ${contactRole.toLowerCase()} can open Sign in → Set up your password with OTP and use ${created.administratorPhone ?? "their registered phone number"}.`,
      );
      setPage(1);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : `Unable to create the ${product} workspace.`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function approveRegistrationRequest(request: Workspace) {
    if (!request.registrationRequest) return;
    if (!approvalPlanId) {
      setError(
        "Choose an active subscription plan before approving this registration.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/platform/workspaces/${product}/registrations/${request.id}/approve`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            planId: approvalPlanId,
            billingMode: product === "EQUB" ? approvalBillingMode : "PER_CYCLE",
          }),
        },
      );
      if (!response.ok) throw new Error(await readError(response));
      setSelectedWorkspace(null);
      setPage(1);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : `Unable to approve the ${product} registration.`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function changeRegistrationStatus(
    request: Workspace,
    status: "REJECTED",
  ) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/platform/workspaces/${product}/registrations/${request.id}/status`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      if (!response.ok) throw new Error(await readError(response));
      setSelectedWorkspace(null);
      setPage(1);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : `Unable to reject the ${product} registration.`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function changeWorkspaceStatus(
    workspace: Workspace,
    status: "ACTIVE" | "SUSPENDED",
  ) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/platform/workspaces/${product}/workspaces/${encodeURIComponent(workspace.tenantId)}/${encodeURIComponent(workspace.id)}/status`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      if (!response.ok) throw new Error(await readError(response));
      setSelectedWorkspace(null);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : `Unable to change the ${product} status.`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteSelected(workspace: Workspace) {
    setBusy(true);
    setError("");
    try {
      const path = workspace.registrationRequest
        ? `/api/platform/workspaces/${product}/registrations/${encodeURIComponent(workspace.id)}`
        : `/api/platform/workspaces/${product}/workspaces/${encodeURIComponent(workspace.tenantId)}/${encodeURIComponent(workspace.id)}`;
      const response = await fetch(path, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error(await readError(response));
      setDirectory((current) => ({
        ...current,
        workspaces: current.workspaces.filter(
          (item) =>
            item.id !== workspace.id || item.tenantId !== workspace.tenantId,
        ),
      }));
      setSelectedWorkspace(null);
      setPage(1);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : `Unable to delete the ${product}.`,
      );
    } finally {
      setBusy(false);
    }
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
      id: request.id,
      tenantId: "",
      tenantName: "",
      name: request.name,
      status: request.status,
      createdAt: request.submittedAt,
      description: request.description,
      administratorPhone: request.administratorPhone,
      registrationRequest: true,
    })),
  ];
  const matchingWorkspaces = tableRows
    .filter((workspace) => {
      const query = search.trim().toLocaleLowerCase();
      const matchesSearch =
        !query ||
        workspace.name.toLocaleLowerCase().includes(query) ||
        workspace.administratorPhone?.includes(query);
      return (
        matchesSearch &&
        (statusFilter === "ALL" || workspace.status === statusFilter) &&
        (tenantFilter === "ALL" || workspace.tenantId === tenantFilter)
      );
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const pageCount = Math.max(
    1,
    Math.ceil(matchingWorkspaces.length / pageSize),
  );
  const visibleWorkspaces = matchingWorkspaces.slice(
    (page - 1) * pageSize,
    page * pageSize,
  );
  const tenantOptions = directory.tenants
    .map((tenant) => ({ value: tenant.tenantId, label: tenant.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const statusOptions = ["PENDING", "SETUP", "ACTIVE", "SUSPENDED"].map(
    (status) => {
      const label = status
        .replaceAll("_", " ")
        .toLowerCase()
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
      return { value: status, label: t(label) };
    },
  );
  const hasFilters =
    !!search.trim() || statusFilter !== "ALL" || tenantFilter !== "ALL";
  const selectedCycles = selectedWorkspace
    ? cyclesByTenant[selectedWorkspace.tenantId]
    : undefined;
  const selectedCycleRequests = selectedWorkspace
    ? cycleRequestsByWorkspace[selectedWorkspace.id]
    : undefined;
  const workspaceCycles = Array.isArray(selectedCycles)
    ? selectedCycles.filter(
        (cycle) => cycle.equbWorkspaceId === selectedWorkspace?.id,
      )
    : [];
  const workspaceCycleRequests = Array.isArray(selectedCycleRequests)
    ? selectedCycleRequests
    : [];
  const unlinkedCycleRequests = workspaceCycleRequests.filter(
    (request) =>
      !request.createdCycleId ||
      !workspaceCycles.some(
        (cycle) => cycle.equbCycleId === request.createdCycleId,
      ),
  );
  const finishedCycleStatuses = [
    "COMPLETED",
    "CLOSED",
    "CANCELLED",
    "ARCHIVED",
    "FINISHED",
  ];
  const isFinishedCycle = (cycle: Cycle) =>
    finishedCycleStatuses.includes(cycle.lifecycleStatus);
  const isOpenCycle = (cycle: Cycle) =>
    cycle.lifecycleStatus === "ACTIVE" || cycle.lifecycleStatus === "READY";
  const sortedWorkspaceCycles = [...workspaceCycles].sort((a, b) => {
    const priority = (cycle: Cycle) =>
      cycle.lifecycleStatus === "ACTIVE"
        ? 0
        : cycle.lifecycleStatus === "READY"
          ? 1
          : cycle.lifecycleStatus === "SUSPENDED"
            ? 2
            : 3;
    return (
      priority(a) - priority(b) ||
      Date.parse(b.startsOn ?? b.createdAt) -
        Date.parse(a.startsOn ?? a.createdAt)
    );
  });
  useEffect(() => {
    if (
      product !== "EQUB" ||
      !selectedWorkspace ||
      autoExpandedWorkspaceId === selectedWorkspace.id ||
      !Array.isArray(selectedCycles) ||
      !Array.isArray(selectedCycleRequests)
    )
      return;
    setAutoExpandedWorkspaceId(selectedWorkspace.id);
    const ongoing = sortedWorkspaceCycles.find(isOpenCycle);
    const pendingRequest = unlinkedCycleRequests.find(
      (request) => request.status === "PENDING",
    );
    if (ongoing)
      setExpandedCycleId((current) => current ?? ongoing.equbCycleId);
    else if (pendingRequest)
      setExpandedCycleId(
        (current) => current ?? `request:${pendingRequest.id}`,
      );
  }, [
    product,
    selectedWorkspace?.id,
    selectedCycles,
    selectedCycleRequests,
    autoExpandedWorkspaceId,
  ]);
  const periodHeading = (cycle: Cycle) => {
    const beginning = cycle.startsOn
      ? t("Started {date}", { date: formatDate(cycle.startsOn) })
      : t("Created {date}", { date: formatDate(cycle.createdAt) });
    const ending = cycle.endsOn
      ? t("Ended {date}", { date: formatDate(cycle.endsOn) })
      : cycle.lifecycleStatus === "ACTIVE"
        ? t("Ongoing")
        : cycle.lifecycleStatus === "READY"
          ? t("Not started")
          : cycle.lifecycleStatus === "SUSPENDED"
            ? t("Suspended")
            : isFinishedCycle(cycle)
              ? t("Finished")
              : t(cycle.lifecycleStatus);
    return `${beginning} · ${ending}`;
  };
  const moneyEtb = (value?: string | null) =>
    `ETB ${Number(value ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return (
    <div className="ui-workflow platform-workspace-manager">
      <div className="platform-management-toolbar">
        <DirectoryToolbar
          search={search}
          onSearchChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          searchPlaceholder={t("Search {product} names", { product })}
          filters={[
            {
              id: "tenant",
              label: t("Tenant"),
              value: tenantFilter,
              onChange: (value) => {
                setTenantFilter(value);
                setPage(1);
              },
              options: tenantOptions,
              allLabel: t("All tenants"),
            },
            {
              id: "status",
              label: t("Status"),
              value: statusFilter,
              onChange: (value) => {
                setStatusFilter(value);
                setPage(1);
              },
              options: statusOptions,
              allLabel: t("All statuses"),
            },
          ]}
          onClearFilters={() => {
            setStatusFilter("ALL");
            setTenantFilter("ALL");
            setPage(1);
          }}
          idPrefix={`platform-${product.toLowerCase()}-directory`}
        />
        <Button type="button" onClick={openCreate}>
          {t("Create {product}", { product })}
        </Button>
      </div>
      {error && !dialogOpen && (
        <Notice tone="error">
          {t(error)}
          <Button type="button" variant="ghost" onClick={() => void load()}>
            {t("Retry")}
          </Button>
        </Notice>
      )}
      {success && !dialogOpen && (
        <Notice tone="success" onDismiss={() => setSuccess("")}>
          {t(success)}
        </Notice>
      )}
      {loading ? (
        <LoadingState label={t("Loading {product} names...", { product })} />
      ) : error && !dialogOpen ? null : (
        <div className="platform-workspace-list">
          {tableRows.length ? (
            matchingWorkspaces.length ? (
              <>
                <DirectoryTable
                  caption={t("{product} names", { product })}
                  pagination={{
                    currentPage: page,
                    totalPages: pageCount,
                    totalItems: matchingWorkspaces.length,
                    pageSize,
                    onPageChange: setPage,
                    onPageSizeChange: (size) => {
                      setPageSize(size);
                      setPage(1);
                    },
                  }}
                >
                  <thead>
                    <tr>
                      <th scope="col">{t("{product} name", { product })}</th>
                      {product !== "EQUB" && (
                        <th scope="col">
                          {t("{role} phone", { role: t(contactRole) })}
                        </th>
                      )}
                      <th scope="col">{t("Code")}</th>
                      <th scope="col">{t("Status")}</th>
                      <th scope="col">{t("Submitted / created")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleWorkspaces.map((workspace) => (
                      <tr
                        key={`${workspace.registrationRequest ? "request" : workspace.tenantId}:${workspace.id}`}
                        className="platform-workspace-row"
                        tabIndex={0}
                        aria-label={t("View {name} details", {
                          name: workspace.name,
                        })}
                        onClick={() => openWorkspace(workspace)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            openWorkspace(workspace);
                          }
                        }}
                      >
                        <td>
                          <strong>{workspace.name}</strong>
                        </td>
                        {product !== "EQUB" && (
                          <td>
                            {workspace.administratorPhone ?? t("Not provided")}
                          </td>
                        )}
                        <td>
                          {workspace.organizationCode ??
                            (workspace.registrationRequest
                              ? t("Awaiting approval")
                              : "-")}
                        </td>
                        <td>
                          <StatusBadge status={workspace.status} />
                        </td>
                        <td>{formatDate(workspace.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </DirectoryTable>
              </>
            ) : (
              <EmptyState
                title={t("No matching {product} names", { product })}
                action={
                  hasFilters && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setSearch("");
                        setStatusFilter("ALL");
                        setTenantFilter("ALL");
                        setPage(1);
                      }}
                    >
                      {t("Clear filters")}
                    </Button>
                  )
                }
              >
                {t("Try changing the search or filter criteria.")}
              </EmptyState>
            )
          ) : (
            <EmptyState
              title={t("No {product} names yet", { product })}
              action={
                canCreate && (
                  <Button type="button" onClick={openCreate}>
                    {t("Create {product}", { product })}
                  </Button>
                )
              }
            >
              {t("Create a {product} to get started.", { product })}
            </EmptyState>
          )}
          {!directory.tenants.length && !tableRows.length && (
            <p className="ui-help">
              {t("No active {product} entitlement is available.", { product })}
            </p>
          )}
        </div>
      )}
      {dialogOpen && (
        <Dialog
          title={t("Create {product}", { product })}
          description={t(
            "A code will be generated automatically. This {product} will have its own organization. Enter the {product} name and {role} details.",
            { product, role: t(contactRole.toLowerCase()) },
          )}
          busy={busy}
          onClose={() => setDialogOpen(false)}
        >
          {error && <Notice tone="error">{t(error)}</Notice>}
          <form noValidate onSubmit={(event) => void create(event)}>
            <fieldset disabled={busy} className="platform-create-form">
              <WorkspaceSetupFields
                product={product}
                idPrefix="platform-workspace"
                errors={createErrors}
                disabled={busy}
              />
              {product === "EQUB" && (
                <Field
                  id="platform-create-billing-mode"
                  label={t("Payment option")}
                  required
                >
                  <Select
                    id="platform-create-billing-mode"
                    value={createBillingMode}
                    onChange={(event) =>
                      setCreateBillingMode(
                        event.target.value as "PER_CYCLE" | "PER_ROUND",
                      )
                    }
                  >
                    <option value="PER_CYCLE">
                      {t("One payment per cycle")}
                    </option>
                    <option value="PER_ROUND">
                      {t("Equal payments per round")}
                    </option>
                  </Select>
                </Field>
              )}
              <Field
                id="platform-create-subscription-plan"
                label={t("Subscription plan · {billing}", {
                  billing:
                    product === "EDIR"
                      ? t("monthly or yearly")
                      : t("per cycle"),
                })}
                required
              >
                <Select
                  id="platform-create-subscription-plan"
                  value={createPlanId}
                  onChange={(event) => setCreatePlanId(event.target.value)}
                  disabled={plansLoading || plans.length === 0}
                  required
                >
                  <option value="">{t("Choose a plan")}</option>
                  {plans.map((plan) => (
                    <option key={plan.planId} value={plan.planId}>
                      {plan.tierName ?? plan.name} ·{" "}
                      {plan.billingInterval === "PER_CYCLE"
                        ? t("Per cycle")
                        : t(plan.billingInterval.toLowerCase())}{" "}
                      · ETB {Number(plan.priceEtb).toLocaleString()}
                    </option>
                  ))}
                </Select>
              </Field>
              {plansError ? (
                <p className="ui-form-error" role="alert">
                  {t("Plans could not be loaded.")} {t(plansError)}
                </p>
              ) : plansLoading ? (
                <p className="ui-muted">{t("Loading active plans...")}</p>
              ) : plans.length === 0 ? (
                <p className="ui-muted">
                  {t(
                    "No active {product} plans are available. Create or activate a plan before creating this organization.",
                    { product },
                  )}
                </p>
              ) : (
                <p className="ui-muted">
                  {product === "EQUB"
                    ? t(
                        "The per-cycle plan will be assigned to Cycle 1. Each later cycle can receive its own plan.",
                      )
                    : t(
                        "The selected monthly or yearly plan will be assigned to this EDIR workspace.",
                      )}
                </p>
              )}
              <div className="ui-dialog-footer">
                <Button
                  type="submit"
                  disabled={
                    busy || plansLoading || plans.length === 0 || !createPlanId
                  }
                >
                  {busy ? t("Creating...") : t("Create {product}", { product })}
                </Button>
              </div>
            </fieldset>
          </form>
        </Dialog>
      )}
      {selectedWorkspace && (
        <Dialog
          title={selectedWorkspace.name}
          description={
            selectedWorkspace.registrationRequest
              ? t("{product} registration request", { product })
              : t("{product} details", { product })
          }
          busy={busy}
          placement="right"
          size={
            product === "EQUB" && !selectedWorkspace.registrationRequest
              ? "wide"
              : "default"
          }
          onClose={() => setSelectedWorkspace(null)}
        >
          {error && <Notice tone="error">{t(error)}</Notice>}
          {success && (
            <Notice tone="success" onDismiss={() => setSuccess("")}>
              {t(success)}
            </Notice>
          )}
          <dl className="ui-config-grid platform-workspace-details">
            <div>
              <dt>{t("{product} name", { product })}</dt>
              <dd>{selectedWorkspace.name}</dd>
            </div>
            <div>
              <dt>{t("Code")}</dt>
              <dd>
                {selectedWorkspace.organizationCode ??
                  (selectedWorkspace.registrationRequest
                    ? t("Assigned on approval")
                    : "-")}
              </dd>
            </div>
            {product !== "EQUB" && (
              <div>
                <dt>{t("{role} phone", { role: t(contactRole) })}</dt>
                <dd>
                  {selectedWorkspace.administratorPhone ?? t("Not provided")}
                </dd>
              </div>
            )}
            <div>
              <dt>{t("Status")}</dt>
              <dd>
                <StatusBadge status={selectedWorkspace.status} />
                {selectedWorkspace.suspensionReason ===
                  "SUBSCRIPTION_LAPSED" && (
                  <small>
                    {" "}
                    {t("Subscription not renewed · renewing reactivates it")}
                  </small>
                )}
              </dd>
            </div>
            <div>
              <dt>
                {selectedWorkspace.registrationRequest
                  ? t("Submitted")
                  : t("Created")}
              </dt>
              <dd>{formatDate(selectedWorkspace.createdAt)}</dd>
            </div>
            <div className="platform-workspace-detail-description">
              <dt>{t("Description")}</dt>
              <dd>
                {selectedWorkspace.description || t("No description provided.")}
              </dd>
            </div>
            {!selectedWorkspace.registrationRequest && product === "EDIR" && (
              <div>
                <dt>{t("Subscription plan")}</dt>
                <dd>
                  {selectedWorkspace.subscriptionPlan
                    ? `${selectedWorkspace.subscriptionPlan.tierName ?? selectedWorkspace.subscriptionPlan.name} · ${t(selectedWorkspace.subscriptionPlan.billingInterval.toLowerCase())} · ETB ${Number(selectedWorkspace.subscriptionPlan.priceEtb).toLocaleString()}`
                    : t("No plan assigned")}
                </dd>
              </div>
            )}
            {!selectedWorkspace.registrationRequest &&
              product === "EDIR" &&
              selectedWorkspace.subscriptionPlan?.expiresAt && (
                <div>
                  <dt>
                    {new Date(selectedWorkspace.subscriptionPlan.expiresAt) <=
                    new Date()
                      ? t("Plan expired")
                      : t("Plan period ends")}
                  </dt>
                  <dd>
                    {formatDate(selectedWorkspace.subscriptionPlan.expiresAt)}
                    {new Date(selectedWorkspace.subscriptionPlan.expiresAt) <=
                    new Date()
                      ? ` · ${t("read-only until renewed")}`
                      : ""}
                  </dd>
                </div>
              )}
          </dl>
          {!selectedWorkspace.registrationRequest && product === "EDIR" && (
            <section
              className="platform-registration-plan-assignment"
              aria-label={t("EDIR subscription plan")}
            >
              <Field
                id="platform-workspace-subscription-plan"
                label={t("Assign or change EDIR plan")}
                required
              >
                <Select
                  id="platform-workspace-subscription-plan"
                  value={workspacePlanId}
                  onChange={(event) => setWorkspacePlanId(event.target.value)}
                  disabled={busy || plansLoading || plans.length === 0}
                  required
                >
                  <option value="">{t("Choose monthly or yearly plan")}</option>
                  {plans.map((plan) => (
                    <option key={plan.planId} value={plan.planId}>
                      {plan.tierName ?? plan.name} ·{" "}
                      {t(plan.billingInterval.toLowerCase())} · ETB{" "}
                      {Number(plan.priceEtb).toLocaleString()}
                    </option>
                  ))}
                </Select>
              </Field>
              {plansError ? (
                <p className="ui-form-error" role="alert">
                  {t("Plans could not be loaded.")} {t(plansError)}
                </p>
              ) : plansLoading ? (
                <p className="ui-muted">{t("Loading active EDIR plans...")}</p>
              ) : plans.length === 0 ? (
                <p className="ui-muted">
                  {t("No active monthly or yearly EDIR plans are available.")}
                </p>
              ) : null}
              <div className="ui-dialog-footer">
                {selectedWorkspace.subscriptionPlan && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void renewWorkspacePlan(selectedWorkspace)}
                  >
                    {busy ? t("Saving...") : t("Renew current plan")}
                  </Button>
                )}
                <Button
                  type="button"
                  disabled={
                    busy ||
                    plansLoading ||
                    plans.length === 0 ||
                    !workspacePlanId ||
                    workspacePlanId ===
                      selectedWorkspace.subscriptionPlan?.planId
                  }
                  onClick={() => void assignWorkspacePlan(selectedWorkspace)}
                >
                  {busy
                    ? t("Saving...")
                    : selectedWorkspace.subscriptionPlan
                      ? t("Change plan")
                      : t("Assign plan")}
                </Button>
              </div>
            </section>
          )}
          {selectedWorkspace.registrationRequest && (
            <section className="platform-registration-plan-assignment">
              {product === "EQUB" && (
                <Field
                  id="platform-registration-billing-mode"
                  label={t("Payment option")}
                  required
                >
                  <Select
                    id="platform-registration-billing-mode"
                    value={approvalBillingMode}
                    onChange={(event) =>
                      setApprovalBillingMode(
                        event.target.value as "PER_CYCLE" | "PER_ROUND",
                      )
                    }
                  >
                    <option value="PER_CYCLE">
                      {t("One payment per cycle")}
                    </option>
                    <option value="PER_ROUND">
                      {t("Equal payments per round")}
                    </option>
                  </Select>
                </Field>
              )}
              <Field
                id="platform-registration-plan"
                label={t("Subscription plan · {billing}", {
                  billing:
                    product === "EDIR"
                      ? t("monthly or yearly")
                      : t("per cycle"),
                })}
                required
              >
                <Select
                  id="platform-registration-plan"
                  value={approvalPlanId}
                  onChange={(event) => setApprovalPlanId(event.target.value)}
                  disabled={busy || plansLoading || plans.length === 0}
                  required
                >
                  <option value="">{t("Choose a plan")}</option>
                  {plans.map((plan) => (
                    <option key={plan.planId} value={plan.planId}>
                      {plan.tierName ?? plan.name} ·{" "}
                      {plan.billingInterval === "PER_CYCLE"
                        ? t("Per cycle")
                        : t(plan.billingInterval.toLowerCase())}{" "}
                      · ETB {Number(plan.priceEtb).toLocaleString()}
                    </option>
                  ))}
                </Select>
              </Field>
              {plansError ? (
                <p className="ui-form-error" role="alert">
                  {t(plansError)}
                </p>
              ) : plansLoading ? (
                <p className="ui-muted">{t("Loading active plans...")}</p>
              ) : plans.length === 0 ? (
                <p className="ui-muted">
                  {t(
                    "No active {product} plans are available. Create or activate a plan before approving this request.",
                    { product },
                  )}
                </p>
              ) : (
                <p className="ui-muted">
                  {product === "EQUB"
                    ? t(
                        "This plan will be assigned to Cycle 1. Assign another per-cycle plan when approving each later cycle.",
                      )
                    : t("This plan will be assigned to the EDIR workspace.")}
                </p>
              )}
            </section>
          )}
          {product === "EQUB" && !selectedWorkspace.registrationRequest && (
            <section
              className="platform-equb-details"
              aria-label={t("EQUB management")}
            >
              <h3>{t("EQUB periods")}</h3>
              {plansError ? (
                <p className="ui-form-error" role="alert">
                  {t("Per-cycle plans could not be loaded.")} {t(plansError)}
                </p>
              ) : !plansLoading && plans.length === 0 ? (
                <p className="ui-muted">
                  {t(
                    "No active EQUB per-cycle plans are available. Create or activate a plan before approving a cycle request.",
                  )}
                </p>
              ) : null}
              {selectedCycles === "loading" ||
              !selectedCycles ||
              selectedCycleRequests === "loading" ||
              !selectedCycleRequests ? (
                <LoadingState
                  label={t("Loading EQUB and request details...")}
                />
              ) : selectedCycles === "error" ||
                selectedCycleRequests === "error" ? (
                <p className="ui-muted">
                  {t("EQUB and request details could not be loaded.")}{" "}
                  {selectedCycles === "error" && (
                    <button
                      type="button"
                      className="platform-inline-retry"
                      onClick={() =>
                        void reloadCycles(selectedWorkspace.tenantId)
                      }
                    >
                      {t("Retry EQUBs")}
                    </button>
                  )}{" "}
                  {selectedCycleRequests === "error" && (
                    <button
                      type="button"
                      className="platform-inline-retry"
                      onClick={() =>
                        void reloadCycleRequests(
                          selectedWorkspace.tenantId,
                          selectedWorkspace.id,
                        )
                      }
                    >
                      {t("Retry requests")}
                    </button>
                  )}
                </p>
              ) : !sortedWorkspaceCycles.length &&
                !unlinkedCycleRequests.length ? (
                <p className="ui-muted">{t("No EQUB periods or requests.")}</p>
              ) : (
                <div className="platform-equb-period-list">
                  {sortedWorkspaceCycles.map((cycle) => {
                    const request = workspaceCycleRequests.find(
                      (item) => item.createdCycleId === cycle.equbCycleId,
                    );
                    const positionsAvailable =
                      cycle.maximumPositions === null
                        ? null
                        : Math.max(
                            0,
                            cycle.maximumPositions - cycle.activePositions,
                          );
                    const planName =
                      cycle.subscriptionTierName ??
                      cycle.subscriptionPlanName ??
                      t("No plan assigned");
                    return (
                      <details
                        key={`period-${cycle.equbCycleId}`}
                        className="platform-equb-period"
                        open={expandedCycleId === cycle.equbCycleId}
                        onToggle={(event) => {
                          const isOpen = event.currentTarget.open;
                          setExpandedCycleId((current) =>
                            isOpen
                              ? cycle.equbCycleId
                              : current === cycle.equbCycleId
                                ? null
                                : current,
                          );
                        }}
                      >
                        <summary>
                          <span className="platform-equb-period-heading">
                            <strong>{periodHeading(cycle)}</strong>
                          </span>
                          <StatusBadge status={cycle.lifecycleStatus} />
                        </summary>
                        <div className="platform-equb-period-content">
                          <dl className="platform-equb-summary-grid">
                            <div>
                              <dt>{t("Saving per person")}</dt>
                              <dd>
                                {cycle.contributionAmount
                                  ? moneyEtb(cycle.contributionAmount)
                                  : "—"}
                              </dd>
                            </div>
                            <div>
                              <dt>{t("Positions")}</dt>
                              <dd>
                                {cycle.maximumPositions === null
                                  ? t("{count} assigned", {
                                      count: cycle.activePositions,
                                    })
                                  : t(
                                      "{filled} filled · {available} available",
                                      {
                                        filled: cycle.activePositions,
                                        available: positionsAvailable ?? 0,
                                      },
                                    )}
                              </dd>
                            </div>
                            <div>
                              <dt>{t("Members")}</dt>
                              <dd>{cycle.participantCount}</dd>
                            </div>
                            <div>
                              <dt>{t("Rounds created")}</dt>
                              <dd>
                                {cycle.collectionRoundsTotal}
                                {cycle.maximumPositions !== null
                                  ? ` / ${cycle.maximumPositions}`
                                  : ""}
                              </dd>
                            </div>
                            <div>
                              <dt>{t("Chairperson")}</dt>
                              <dd>
                                {cycle.chairpersonName ?? t("Not assigned")}
                                <span className="platform-equb-contact">
                                  {cycle.chairpersonPhone ?? t("Not provided")}
                                </span>
                              </dd>
                            </div>
                          </dl>

                          {request && (
                            <div className="platform-equb-request-status">
                              <span>{t("Request")}</span>
                              <StatusBadge status={request.status} />
                              <span>
                                {t("Requested {date}", {
                                  date: formatDate(request.requestedAt),
                                })}
                              </span>
                              {request.reviewNote && (
                                <small>{request.reviewNote}</small>
                              )}
                            </div>
                          )}

                          <section className="platform-equb-subscription">
                            <div className="platform-equb-subscription-heading">
                              <div>
                                <h4>{t("Subscription")}</h4>
                                <strong>{planName}</strong>
                              </div>
                              {cycle.priceEtb && (
                                <strong>{moneyEtb(cycle.priceEtb)}</strong>
                              )}
                              <span className="ui-muted">
                                {cycle.billingMode === "PER_ROUND"
                                  ? t("Per round")
                                  : t("Per cycle")}
                              </span>
                            </div>
                            {cycle.billingMode === "PER_ROUND" ? (
                              <>
                                {cycle.lifecycleStatus === "READY" &&
                                  !cycle.installments?.length && (
                                    <p className="ui-muted platform-equb-schedule-note">
                                      {t(
                                        "The payment schedule will appear when this EQUB starts.",
                                      )}{" "}
                                      <Button
                                        type="button"
                                        variant="secondary"
                                        disabled={busy}
                                        onClick={() =>
                                          void changeCycleBillingMode(
                                            cycle,
                                            "PER_CYCLE",
                                          )
                                        }
                                      >
                                        {t("Use per-cycle billing")}
                                      </Button>
                                    </p>
                                  )}
                                {(cycle.installments?.length ?? 0) > 0 ? (
                                  <div className="platform-details-table-scroll platform-installment-table">
                                    <DataTable
                                      caption={`${periodHeading(cycle)} subscription payments`}
                                    >
                                      <thead>
                                        <tr>
                                          <th>{t("Round")}</th>
                                          <th>{t("Amount (ETB)")}</th>
                                          <th>{t("Payment type")}</th>
                                          <th>{t("Evidence")}</th>
                                          <th>{t("Action")}</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {cycle.installments!.map((item) => (
                                          <tr
                                            id={`platform-installment-${item.installmentId}`}
                                            key={item.installmentId}
                                            className={
                                              item.status === "SUBMITTED"
                                                ? "platform-installment-pending"
                                                : undefined
                                            }
                                          >
                                            <td>
                                              <strong>
                                                {t("Round {number}", {
                                                  number: item.installmentNo,
                                                })}
                                              </strong>
                                            </td>
                                            <td>
                                              <strong>
                                                {moneyEtb(item.amountEtb)}
                                              </strong>
                                            </td>
                                            <td>
                                              <div className="platform-installment-payment-details">
                                                <strong>
                                                  {item.paymentMethod
                                                    ? t(
                                                        paymentMethodLabel(
                                                          item.paymentMethod,
                                                        ),
                                                      )
                                                    : item.status ===
                                                          "SCHEDULED" ||
                                                        item.status === "DUE"
                                                      ? t("Not submitted")
                                                      : "—"}
                                                </strong>
                                                {item.status ===
                                                  "SUBMITTED" && (
                                                  <small>
                                                    {item.submittedByName
                                                      ? t(
                                                          "Submitted by {name}",
                                                          {
                                                            name: item.submittedByName,
                                                          },
                                                        )
                                                      : t(
                                                          "Submitted by officer",
                                                        )}
                                                    {item.submittedAt
                                                      ? ` · ${formatDate(item.submittedAt)}`
                                                      : ""}
                                                  </small>
                                                )}
                                                {item.paymentReference && (
                                                  <small>
                                                    {t("Reference")}:{" "}
                                                    {item.paymentReference}
                                                  </small>
                                                )}
                                                {item.notes && (
                                                  <small>{item.notes}</small>
                                                )}
                                              </div>
                                            </td>
                                            <td>
                                              {item.evidenceFileId ? (
                                                <a
                                                  className="platform-installment-evidence"
                                                  href={`/api/platform/tenants/${encodeURIComponent(selectedWorkspace.tenantId)}/files/subscription-installments/${encodeURIComponent(item.subscriptionId)}/${encodeURIComponent(item.installmentId)}`}
                                                  target="_blank"
                                                  rel="noreferrer noopener"
                                                >
                                                  {t("Open")}
                                                </a>
                                              ) : (
                                                "—"
                                              )}
                                            </td>
                                            <td>
                                              {item.status === "SUBMITTED" ? (
                                                <div className="platform-installment-review-controls">
                                                  <div>
                                                    <Button
                                                      type="button"
                                                      disabled={busy}
                                                      onClick={() =>
                                                        void reviewCycleInstallment(
                                                          cycle,
                                                          item,
                                                          "APPROVE",
                                                        )
                                                      }
                                                    >
                                                      {t("Approve")}
                                                    </Button>
                                                    <Button
                                                      type="button"
                                                      variant="secondary"
                                                      disabled={busy}
                                                      onClick={() =>
                                                        void reviewCycleInstallment(
                                                          cycle,
                                                          item,
                                                          "REJECT",
                                                        )
                                                      }
                                                    >
                                                      {t("Reject")}
                                                    </Button>
                                                  </div>
                                                </div>
                                              ) : item.status === "PAID" ? (
                                                <span className="platform-installment-paid">
                                                  {t("Paid")}
                                                  {(item.paymentDate ??
                                                  item.paidAt ??
                                                  item.reviewedAt)
                                                    ? ` · ${formatDate((item.paymentDate ?? item.paidAt ?? item.reviewedAt)!)}`
                                                    : ""}
                                                </span>
                                              ) : item.status === "REJECTED" ? (
                                                <span>
                                                  <StatusBadge status="REJECTED" />
                                                  {item.reviewNote && (
                                                    <small className="platform-installment-review-note">
                                                      {item.reviewNote}
                                                    </small>
                                                  )}
                                                </span>
                                              ) : (
                                                <span className="ui-muted">
                                                  {t(
                                                    item.status === "DUE"
                                                      ? "Awaiting payment"
                                                      : "Scheduled",
                                                  )}
                                                </span>
                                              )}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </DataTable>
                                  </div>
                                ) : (
                                  <p className="ui-muted">
                                    {t(
                                      "The payment schedule will appear when this EQUB starts.",
                                    )}
                                  </p>
                                )}
                              </>
                            ) : (
                              <p className="platform-equb-per-cycle-summary">
                                {t("One payment for this EQUB")}
                              </p>
                            )}
                          </section>
                        </div>
                      </details>
                    );
                  })}
                  {unlinkedCycleRequests.map((request) => {
                    const predecessor = workspaceCycles.find(
                      (cycle) =>
                        cycle.equbCycleId === request.predecessorCycleId,
                    );
                    const requestPanelId = `request:${request.id}`;
                    return (
                      <details
                        key={`request-${request.id}`}
                        className="platform-equb-period"
                        open={expandedCycleId === requestPanelId}
                        onToggle={(event) => {
                          const isOpen = event.currentTarget.open;
                          setExpandedCycleId((current) =>
                            isOpen
                              ? requestPanelId
                              : current === requestPanelId
                                ? null
                                : current,
                          );
                        }}
                      >
                        <summary>
                          <span className="platform-equb-period-heading">
                            <strong>{t("New EQUB request")}</strong>
                            <span>
                              {t("Requested {date}", {
                                date: formatDate(request.requestedAt),
                              })}
                              {predecessor
                                ? ` · ${t("After {period}", { period: periodHeading(predecessor) })}`
                                : request.predecessorCycleId
                                  ? ` · ${t("After previous EQUB")}`
                                  : ` · ${t("First EQUB")}`}
                            </span>
                          </span>
                          <StatusBadge status={request.status} />
                        </summary>
                        <div className="platform-equb-period-content">
                          {request.reviewNote && (
                            <p className="ui-muted">
                              {t("Review note")}: {request.reviewNote}
                            </p>
                          )}
                          {request.status === "PENDING" && (
                            <div className="platform-equb-request-review">
                              <Field
                                id={`cycle-request-plan-${request.id}`}
                                label={t("Subscription plan")}
                                required
                              >
                                <Select
                                  value={cyclePlanByRequest[request.id] ?? ""}
                                  onChange={(event) =>
                                    setCyclePlanByRequest((current) => ({
                                      ...current,
                                      [request.id]: event.target.value,
                                    }))
                                  }
                                  disabled={
                                    busy || plansLoading || plans.length === 0
                                  }
                                >
                                  <option value="">
                                    {t("Choose per-cycle plan")}
                                  </option>
                                  {plans.map((plan) => (
                                    <option
                                      key={plan.planId}
                                      value={plan.planId}
                                    >
                                      {plan.tierName ?? plan.name} ·{" "}
                                      {moneyEtb(plan.priceEtb)}
                                    </option>
                                  ))}
                                </Select>
                              </Field>
                              <Field
                                id={`cycle-request-billing-${request.id}`}
                                label={t("Payment option")}
                              >
                                <Select
                                  value={
                                    cycleBillingByRequest[request.id] ??
                                    "PER_CYCLE"
                                  }
                                  onChange={(event) =>
                                    setCycleBillingByRequest((current) => ({
                                      ...current,
                                      [request.id]: event.target.value as
                                        | "PER_CYCLE"
                                        | "PER_ROUND",
                                    }))
                                  }
                                  disabled={busy}
                                >
                                  <option value="PER_CYCLE">
                                    {t("Per cycle")}
                                  </option>
                                  <option value="PER_ROUND">
                                    {t("Per round")}
                                  </option>
                                </Select>
                              </Field>
                              <div className="platform-equb-request-actions">
                                <Button
                                  type="button"
                                  disabled={
                                    busy || !cyclePlanByRequest[request.id]
                                  }
                                  onClick={() =>
                                    void reviewCycleRequest(
                                      request,
                                      "approve",
                                      undefined,
                                      cyclePlanByRequest[request.id],
                                      cycleBillingByRequest[request.id] ??
                                        "PER_CYCLE",
                                    )
                                  }
                                >
                                  {t("Approve")}
                                </Button>
                                <Button
                                  type="button"
                                  variant="secondary"
                                  disabled={busy}
                                  onClick={() =>
                                    void reviewCycleRequest(request, "reject")
                                  }
                                >
                                  {t("Reject")}
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      </details>
                    );
                  })}
                </div>
              )}
            </section>
          )}
          <div className="ui-dialog-footer platform-workspace-actions">
            {selectedWorkspace.registrationRequest ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setDeleteTarget(selectedWorkspace)}
                >
                  {t("Delete request")}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    void changeRegistrationStatus(selectedWorkspace, "REJECTED")
                  }
                >
                  {t("Reject")}
                </Button>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void approveRegistrationRequest(selectedWorkspace)
                  }
                >
                  {busy
                    ? t("Approving...")
                    : t("Approve {product}", { product })}
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={
                    busy || selectedWorkspace.status === "DECOMMISSIONED"
                  }
                  onClick={() => setDeleteTarget(selectedWorkspace)}
                >
                  {t("Delete")}
                </Button>
                {selectedWorkspace.status !== "DECOMMISSIONED" && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy || selectedWorkspace.status === "SETUP"}
                    onClick={() =>
                      void changeWorkspaceStatus(
                        selectedWorkspace,
                        selectedWorkspace.status === "SUSPENDED"
                          ? "ACTIVE"
                          : "SUSPENDED",
                      )
                    }
                  >
                    {selectedWorkspace.status === "SUSPENDED"
                      ? t("Activate {product}", { product })
                      : t("Suspend {product}", { product })}
                  </Button>
                )}
                {selectedWorkspace.status === "SETUP" && (
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void changeWorkspaceStatus(selectedWorkspace, "ACTIVE")
                    }
                  >
                    {t("Activate {product}", { product })}
                  </Button>
                )}
              </>
            )}
          </div>
        </Dialog>
      )}
      {deleteTarget && (
        <ConfirmationDialog
          title={
            deleteTarget.registrationRequest
              ? t("Delete pending {product} request?", { product })
              : t("Remove {product}?", { product })
          }
          description={
            deleteTarget.registrationRequest
              ? t(
                  "Delete the pending {product} registration for {name}? This cannot be undone.",
                  { product, name: deleteTarget.name },
                )
              : t(
                  "Remove {name} permanently from the {product} directory? It will disappear from this list and access will be blocked. Records remain archived for audit.",
                  { name: deleteTarget.name, product },
                )
          }
          confirmLabel={
            deleteTarget.registrationRequest
              ? t("Delete request")
              : t("Remove {product}", { product })
          }
          confirmVariant="danger"
          busy={busy}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDeleteSelected()}
        />
      )}
      {rejectCycleTarget && (
        <ConfirmationDialog
          title={t("Reject cycle request?")}
          description={t("Reject the new EQUB request for {workspace}?", {
            workspace: rejectCycleTarget.workspaceName,
          })}
          confirmLabel={t("Reject request")}
          confirmVariant="danger"
          busy={busy}
          onCancel={() => setRejectCycleTarget(null)}
          onConfirm={() => void confirmCycleRejection()}
        >
          <Field
            id="cycle-request-review-note"
            label={t("Reason for rejection")}
          >
            <Input
              id="cycle-request-review-note"
              value={reviewNote}
              maxLength={1000}
              required
              autoFocus
              disabled={busy}
              onChange={(event) => {
                setReviewNote(event.target.value);
                setConfirmationError("");
              }}
            />
          </Field>
          {error && <Notice tone="error">{t(error)}</Notice>}
          {confirmationError && (
            <Notice tone="error">{t(confirmationError)}</Notice>
          )}
        </ConfirmationDialog>
      )}
      <style jsx>{`
        .platform-equb-details {
          margin: 1.5rem 0;
        }
        .platform-equb-details h3 {
          margin: 1.25rem 0 0.6rem;
          font-size: 1rem;
        }
        .platform-equb-period-list {
          display: grid;
          gap: 0.65rem;
        }
        .platform-equb-period {
          overflow: hidden;
          border: 1px solid var(--ui-border);
          border-radius: 0.65rem;
          background: var(--ui-surface);
        }
        .platform-equb-period[open] {
          border-color: color-mix(
            in srgb,
            var(--ui-primary) 38%,
            var(--ui-border)
          );
          box-shadow: 0 2px 8px rgb(15 23 42 / 4%);
        }
        .platform-equb-period > summary {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.8rem;
          padding: 0.85rem 1rem;
          cursor: pointer;
          list-style: none;
        }
        .platform-equb-period > summary::-webkit-details-marker {
          display: none;
        }
        .platform-equb-period > summary::after {
          content: "+";
          order: 2;
          color: var(--ui-muted);
          font-size: 1.25rem;
          line-height: 1;
        }
        .platform-equb-period[open] > summary::after {
          content: "−";
        }
        .platform-equb-period-heading {
          display: grid;
          gap: 0.2rem;
          min-width: 0;
        }
        .platform-equb-period-heading strong {
          color: var(--ui-ink);
          font-size: 0.98rem;
        }
        .platform-equb-period-heading > span {
          color: var(--ui-muted);
          font-size: 0.84rem;
        }
        .platform-equb-period-content {
          display: grid;
          gap: 1rem;
          padding: 0.9rem 1rem 1rem;
          border-top: 1px solid var(--ui-border);
        }
        .platform-equb-summary-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.8rem 1.25rem;
          margin: 0;
        }
        .platform-equb-summary-grid > div {
          min-width: 0;
        }
        .platform-equb-summary-grid dt {
          color: var(--ui-muted);
          font-size: 0.78rem;
        }
        .platform-equb-summary-grid dd {
          display: grid;
          gap: 0.15rem;
          margin: 0.2rem 0 0;
          color: var(--ui-ink);
          font-weight: 650;
          overflow-wrap: anywhere;
        }
        .platform-equb-contact {
          color: var(--ui-muted);
          font-size: 0.85rem;
          font-weight: 450;
        }
        .platform-equb-request-status {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.5rem;
          color: var(--ui-muted);
          font-size: 0.85rem;
        }
        .platform-equb-request-status small {
          flex-basis: 100%;
        }
        .platform-equb-subscription {
          display: grid;
          gap: 0.7rem;
          padding-top: 0.8rem;
          border-top: 1px solid var(--ui-border);
        }
        .platform-equb-subscription-heading {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.35rem 0.8rem;
        }
        .platform-equb-subscription-heading > div {
          display: grid;
          gap: 0.15rem;
          margin-right: auto;
        }
        .platform-equb-subscription-heading h4 {
          margin: 0;
          color: var(--ui-muted);
          font-size: 0.78rem;
          font-weight: 500;
        }
        .platform-equb-subscription-heading > strong {
          color: var(--ui-ink);
        }
        .platform-equb-per-cycle-summary {
          margin: 0;
          color: var(--ui-muted);
          font-size: 0.88rem;
        }
        .platform-equb-schedule-note {
          margin: 0;
        }
        .platform-equb-request-review {
          display: grid;
          grid-template-columns: minmax(220px, 1.5fr) minmax(160px, 1fr) auto;
          align-items: end;
          gap: 0.75rem;
        }
        .platform-equb-request-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
        }
        .platform-details-table-scroll {
          max-width: 100%;
          overflow-x: auto;
        }
        .platform-details-table-scroll :global(table) {
          min-width: 900px;
        }
        .platform-details-table-scroll :global(thead th) {
          background: var(--ui-selected);
          color: var(--ui-ink);
          font-weight: 700;
          border-bottom: 2px solid var(--ui-primary);
        }
        .platform-details-table-scroll :global(tbody td) {
          color: var(--ui-ink);
        }
        .platform-request-actions {
          display: inline-flex;
          gap: 0.4rem;
        }
        .platform-request-actions :global(.platform-cycle-plan-select),
        .platform-request-actions :global(.platform-cycle-billing-select) {
          width: 280px;
          min-width: 280px;
          flex: 0 0 280px;
        }
        .platform-inline-retry {
          border: 0;
          padding: 0;
          background: none;
          color: var(--ui-link, #2563eb);
          text-decoration: underline;
          cursor: pointer;
          font: inherit;
        }
        .platform-installment-table :global(table) {
          min-width: 760px;
        }
        .platform-installment-table :global(thead th:nth-child(1)) {
          min-width: 110px;
        }
        .platform-installment-table :global(thead th:nth-child(2)) {
          min-width: 135px;
        }
        .platform-installment-table :global(thead th:nth-child(3)) {
          min-width: 205px;
        }
        .platform-installment-table :global(thead th:nth-child(4)) {
          min-width: 100px;
        }
        .platform-installment-table :global(thead th:nth-child(5)) {
          min-width: 190px;
        }
        .platform-installment-review-controls {
          min-width: 0;
        }
        .platform-installment-paid {
          white-space: nowrap;
          font-weight: 650;
        }
        @media (max-width: 640px) {
          .platform-equb-period > summary {
            align-items: flex-start;
            padding: 0.75rem;
          }
          .platform-equb-period-content {
            padding: 0.75rem;
          }
          .platform-equb-summary-grid {
            grid-template-columns: 1fr;
            gap: 0.65rem;
          }
          .platform-equb-request-review {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
