"use client";
import { Fragment, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  DataTable,
  DirectoryToolbar,
  EmptyState,
  EvidenceUpload,
  Field,
  Input,
  Notice,
  Pagination,
  SectionCard,
  Select,
} from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import {
  evidenceHint,
  isTransfer,
  paymentMethodLabel,
  paymentMethodOptions,
} from "../../lib/payment-methods";
import { validationMessage } from "../../components/ui/forms";
import { EdirValidation } from "../../../../../packages/validation/src/index.js";
import { PaymentEvidencePreview } from "./payment-evidence-preview";
import { PaymentHistory } from "./payment-history";
import { edirAction } from "./actions";

type Interval = "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY" | "CUSTOM";
type Member = {
  membershipId: string;
  memberNumber: string;
  memberName: string;
};
type PaymentEvidenceFile = {
  fileId: string;
  filename: string;
  mediaType: string;
};
type Payment = {
  amount: string;
  paidAt: string;
  method: string;
  reference?: string | null;
  evidence?: PaymentEvidenceFile[];
};
type Obligation = {
  obligationId: string;
  batchId?: string | null;
  scheduleId?: string | null;
  scheduleInterval?: Interval | null;
  scheduleCustomIntervalDays?: number | null;
  collectionTime?: string | null;
  membershipId: string;
  memberNumber: string;
  memberName: string;
  workspaceName?: string;
  type: string;
  reason: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  dueDate: string;
  createdAt?: string;
  amount: string;
  allocatedAmount: string;
  paidAmount?: string;
  outstandingAmount: string;
  currency: string;
  status: string;
  payments: Payment[];
};
type PaymentRequest = {
  requestId: string;
  obligationId: string;
  membershipId?: string;
  memberNumber?: string;
  memberName?: string;
  workspaceName?: string;
  type: string;
  amount: string;
  currency: string;
  paymentMethod: string;
  paidAt: string;
  externalReference: string | null;
  memberNote: string | null;
  evidenceFileId?: string | null;
  evidenceFilename?: string | null;
  evidenceMediaType?: string | null;
  status: string;
  submittedAt: string;
  reviewNote: string | null;
};
type AssignedActivity = {
  assignmentId: string;
  workspaceName: string;
  memberNumber?: string;
  memberName?: string;
  affectedHousehold: string;
  subjectName: string;
  activityType: string;
  assignmentRole?: "COORDINATOR" | "MEMBER";
  coordinatorMembershipId?: string | null;
  scheduledDate: string | null;
  note: string | null;
  status: string;
};
type CoordinatorCandidate = {
  membershipId: string;
  memberNumber: string;
  memberName: string;
  assignmentStatus: "ASSIGNED" | "AVAILABLE";
};
type CustomAmount = { id: string; name: string; amount: string };
type AmountSettings = {
  obligationAmounts: Record<string, string>;
  penaltyAmounts: Record<string, string>;
  customObligationAmounts?: CustomAmount[];
  customPenaltyAmounts?: CustomAmount[];
};
type FinancePage = {
  schedule: {
    version: number;
    amount: string;
    currency: string;
    interval: Interval;
    customIntervalDays: number | null;
    effectiveFrom: string;
    firstDueDate?: string;
    collectionTime: string;
  } | null;
  schedules?: {
    workspaceId: string;
    workspaceName: string;
    amount: string;
    currency: string;
    interval: Interval;
    customIntervalDays: number | null;
    effectiveFrom: string;
    firstDueDate?: string;
    collectionTime: string;
  }[];
  members: Member[];
  obligations: Obligation[];
  amountSettings?: AmountSettings;
  paymentRequests?: PaymentRequest[];
  eventAssistance?: AssignedActivity[];
  eventAssistanceLoadError?: boolean;
  generatedCount?: number;
};
const intervalLabel: Record<Interval, string> = {
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  QUARTERLY: "Quarterly",
  YEARLY: "Yearly",
  CUSTOM: "Custom",
};
const typeLabel: Record<string, string> = {
  REGULAR_CONTRIBUTION: "Regular contribution",
  PENALTY: "Penalty Fee",
  ACCIDENT: "Accident-related",
  DONATION: "Donation",
  EVENT: "Event",
  OTHER: "Other",
};
function intervalName(interval: Interval, customDays?: number | null) {
  return interval === "CUSTOM"
    ? `Every ${customDays ?? 1} days`
    : intervalLabel[interval];
}
function localToday() {
  return new Date().toISOString().slice(0, 10);
}
function formatETB(value: string) {
  const amount = Number(value);
  return `ETB ${Number.isFinite(amount) ? new Intl.NumberFormat("en-ET", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount) : value}`;
}
function paymentInputAmount(value?: string) {
  if (!value) return "";
  const [whole, fraction] = value.split(".");
  const trimmedFraction = fraction?.replace(/0+$/, "");
  return trimmedFraction ? `${whole}.${trimmedFraction}` : (whole ?? "");
}
function PaymentRequestEvidencePreview({
  tenantId,
  request,
}: {
  tenantId: string;
  request: PaymentRequest;
}) {
  return (
    <PaymentEvidencePreview
      tenantId={tenantId}
      fileId={request.evidenceFileId}
      filename={request.evidenceFilename}
      mediaType={request.evidenceMediaType}
    />
  );
}
function ObligationPaymentEvidence({
  tenantId,
  requests,
}: {
  tenantId: string;
  requests: PaymentRequest[];
}) {
  const pendingFiles = requests.filter(
    (request) => request.status === "PENDING" && request.evidenceFileId,
  );
  if (!pendingFiles.length) return null;
  return (
    <section className="edir-obligation-detail-payments">
      <h3>Pending request evidence</h3>
      <div className="edir-evidence-preview-list">
        {pendingFiles.map((request) => (
          <div key={`request-${request.requestId}`}>
            <span className="edir-evidence-request-caption">
              Submitted {formatDate(request.submittedAt)}
            </span>
            <PaymentRequestEvidencePreview
              tenantId={tenantId}
              request={request}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
function paidDate(item: Obligation) {
  const latestPayment = item.payments.reduce(
    (latest, payment) => (payment.paidAt > latest ? payment.paidAt : latest),
    "",
  );
  return latestPayment ? formatDate(latestPayment) : "-";
}
function contributionDeadline(item: Obligation) {
  return item.collectionTime
    ? Date.parse(`${item.dueDate}T${item.collectionTime}:00+03:00`)
    : Number.NaN;
}

export function EdirContributions({
  tenantId,
  workspaceId,
  memberView,
  canRecordContributions,
  initial,
  loadError,
  view = "contributions",
  focusPaymentRequestId,
  focusObligationId,
  standalonePage,
}: {
  tenantId: string;
  workspaceId?: string;
  memberView: boolean;
  canRecordContributions: boolean;
  initial: FinancePage;
  loadError: boolean;
  view?: "contributions" | "obligations";
  focusPaymentRequestId?: string;
  focusObligationId?: string;
  standalonePage?: "assigned-activities";
}) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [dialog, setDialog] = useState<
    | "obligation"
    | "payment"
    | "member-payment-request"
    | "review-payment-request"
    | "coordinator-assign"
    | "contribution-penalty"
    | null
  >(null);
  const [oneOffType, setOneOffType] = useState("PENALTY");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    loadError
      ? "We couldn't load the EDIR financial register. Refresh and try again."
      : "",
  );
  const [notice, setNotice] = useState(
    initial.generatedCount
      ? `${initial.generatedCount} scheduled contribution obligation${initial.generatedCount === 1 ? " was" : "s were"} generated.`
      : "",
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [collectedDateFilter, setCollectedDateFilter] = useState("ALL");
  const [obligationTypeFilter, setObligationTypeFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [activityPage, setActivityPage] = useState(1);
  const [activityPageSize, setActivityPageSize] = useState(10);
  const [coordinatorAssignment, setCoordinatorAssignment] =
    useState<AssignedActivity | null>(null);
  const [coordinatorCandidates, setCoordinatorCandidates] = useState<
    CoordinatorCandidate[]
  >([]);
  const [coordinatorCandidateQuery, setCoordinatorCandidateQuery] =
    useState("");
  const [coordinatorCandidatePage, setCoordinatorCandidatePage] = useState(1);
  const [coordinatorCandidateTotal, setCoordinatorCandidateTotal] = useState(0);
  const [selectedCoordinatorCandidates, setSelectedCoordinatorCandidates] =
    useState<string[]>([]);
  const [coordinatorCandidatesLoading, setCoordinatorCandidatesLoading] =
    useState(false);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [evidenceFileId, setEvidenceFileId] = useState<string | undefined>();
  const [requestEvidenceFileId, setRequestEvidenceFileId] = useState<
    string | undefined
  >();
  const [paymentObligationId, setPaymentObligationId] = useState("");
  const [requestPaymentMethod, setRequestPaymentMethod] = useState("CASH");
  const [requestObligationId, setRequestObligationId] = useState("");
  const [selectedObligation, setSelectedObligation] =
    useState<Obligation | null>(null);
  const [
    selectedContributionPenaltyMemberships,
    setSelectedContributionPenaltyMemberships,
  ] = useState<string[]>([]);
  const [contributionPenaltyCategoryId, setContributionPenaltyCategoryId] =
    useState<string | null>(null);
  const [contributionPenaltySearch, setContributionPenaltySearch] =
    useState("");
  const [contributionPenaltyPage, setContributionPenaltyPage] = useState(1);
  const contributionPenaltyPageSize = 10;
  const [contributionPenaltyError, setContributionPenaltyError] = useState("");
  const [currentTime, setCurrentTime] = useState(0);
  const [expandedObligationCategory, setExpandedObligationCategory] = useState<
    string | null
  >(null);
  const [expandedContributionCategory, setExpandedContributionCategory] =
    useState<string | null>(null);
  const [categoryMemberSearch, setCategoryMemberSearch] = useState("");
  const [categoryMemberStatus, setCategoryMemberStatus] = useState("ALL");
  const [categoryMemberPage, setCategoryMemberPage] = useState(1);
  const [categoryMemberPageSize, setCategoryMemberPageSize] = useState(10);
  const [selectedPaymentRequest, setSelectedPaymentRequest] =
    useState<PaymentRequest | null>(null);
  const [paymentRequestNote, setPaymentRequestNote] = useState("");
  const [selectedMemberships, setSelectedMemberships] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [memberPage, setMemberPage] = useState(1);
  const memberPageSize = 5;
  useEffect(() => {
    setData(initial);
  }, [initial]);
  useEffect(() => {
    if (!focusPaymentRequestId || memberView) return;
    const request = initial.paymentRequests?.find(
      (item) =>
        item.requestId === focusPaymentRequestId && item.status === "PENDING",
    );
    if (request) beginPaymentRequestReview(request);
    // A dashboard link should open the selected pending request once on page entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusPaymentRequestId, initial.paymentRequests, memberView]);
  useEffect(() => {
    if (!focusObligationId || memberView || view !== "obligations") return;
    const obligation = initial.obligations.find(
      (item) => item.obligationId === focusObligationId,
    );
    if (obligation) setSelectedObligation(obligation);
  }, [focusObligationId, initial.obligations, memberView, view]);
  useEffect(() => {
    setCurrentTime(Date.now());
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  console.log(
    "%capps/web/src/features/edir/contributions.tsx:125 initial",
    "color: #007acc;",
    initial,
  );
  useEffect(() => {
    if (
      dialog !== "coordinator-assign" ||
      !coordinatorAssignment ||
      !memberView
    )
      return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setCoordinatorCandidatesLoading(true);
      setError("");
      try {
        const query = new URLSearchParams({
          q: coordinatorCandidateQuery,
          page: String(coordinatorCandidatePage),
        });
        const response = await fetch(
          `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/activities/${encodeURIComponent(coordinatorAssignment.assignmentId)}/assignable-members?${query}`,
          {
            credentials: "same-origin",
            cache: "no-store",
            signal: controller.signal,
          },
        );
        const payload = (await response.json().catch(() => null)) as {
          members?: CoordinatorCandidate[];
          total?: number;
          message?: string;
        } | null;
        if (!response.ok || !payload)
          throw new Error(
            payload?.message || "We couldn't load members for this activity.",
          );
        setCoordinatorCandidates(payload.members ?? []);
        setCoordinatorCandidateTotal(payload.total ?? 0);
      } catch (cause) {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : "We couldn't load members for this activity.",
          );
      } finally {
        if (!controller.signal.aborted) setCoordinatorCandidatesLoading(false);
      }
    }, 200);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [
    dialog,
    coordinatorAssignment,
    coordinatorCandidateQuery,
    coordinatorCandidatePage,
    tenantId,
    memberView,
  ]);

  const pageObligations = data.obligations.filter((item) =>
    view === "contributions"
      ? item.type === "REGULAR_CONTRIBUTION"
      : item.type !== "REGULAR_CONTRIBUTION",
  );
  const paymentRequests = data.paymentRequests ?? [];
  const pendingRequestsByObligation = useMemo(() => {
    const requests = new Map<string, PaymentRequest[]>();
    for (const request of paymentRequests)
      if (request.status === "PENDING") {
        const existing = requests.get(request.obligationId) ?? [];
        existing.push(request);
        requests.set(request.obligationId, existing);
      }
    return requests;
  }, [paymentRequests]);
  const pendingRequestFor = (item: Obligation) =>
    pendingRequestsByObligation.get(item.obligationId)?.[0] ?? null;
  const paymentStatusFor = (item: Obligation) => {
    if (pendingRequestFor(item)) return "PENDING";
    const outstanding = Number(item.outstandingAmount);
    if (outstanding <= 0) return "PAID";
    const paid = Number(
      item.allocatedAmount ?? Math.max(0, Number(item.amount) - outstanding),
    );
    return paid > 0 ? "PARTIAL" : "UNPAID";
  };
  const paymentStatusLabel = (status: string) =>
    status === "PENDING"
      ? "Pending"
      : status === "PAID"
        ? "Paid"
        : status === "PARTIAL"
          ? "Partially paid"
          : "Unpaid";
  const isContributionPenaltyDue = (item: Obligation) =>
    !memberView &&
    canRecordContributions &&
    item.type === "REGULAR_CONTRIBUTION" &&
    ["UNPAID", "PARTIAL"].includes(paymentStatusFor(item)) &&
    Number.isFinite(contributionDeadline(item)) &&
    currentTime >= contributionDeadline(item);
  const selectedPendingRequest = selectedObligation
    ? pendingRequestFor(selectedObligation)
    : null;
  const selectedCustomObligation = oneOffType.startsWith("CUSTOM_OBLIGATION:")
    ? data.amountSettings?.customObligationAmounts?.find(
        (item) => item.id === oneOffType.slice("CUSTOM_OBLIGATION:".length),
      )
    : undefined;
  const fixedOneOffAmount =
    selectedCustomObligation?.amount ??
    data.amountSettings?.obligationAmounts[oneOffType] ??
    "";
  const latePenaltyAmount =
    data.amountSettings?.penaltyAmounts.LATE_CONTRIBUTION ?? "";
  const obligationTypeName = (type: string, reason: string | null) => {
    const custom = [
      ...(data.amountSettings?.customObligationAmounts ?? []),
      ...(data.amountSettings?.customPenaltyAmounts ?? []),
    ].find((item) => reason?.startsWith(`${item.name}: `));
    return custom?.name ?? typeLabel[type] ?? type;
  };
  const collectedDateOptions = useMemo(() => {
    const dates = new Map<string, string>();
    for (const item of pageObligations) {
      dates.set(item.dueDate, formatDate(item.dueDate));
    }
    return [...dates.entries()].sort(([first], [second]) =>
      first.localeCompare(second),
    );
  }, [pageObligations]);
  const selectedMembershipSet = useMemo(
    () => new Set(selectedMemberships),
    [selectedMemberships],
  );
  const filtered = useMemo(
    () =>
      pageObligations.filter((item) => {
        const text =
          `${item.memberName} ${item.memberNumber} ${item.workspaceName ?? ""} ${typeLabel[item.type] ?? item.type} ${item.reason ?? ""} ${item.periodStart ?? ""} ${item.periodEnd ?? ""}`.toLowerCase();
        const paymentStatus = paymentStatusFor(item);
        const collectedDate = item.dueDate;
        const matchesBalance =
          view === "obligations" || (!memberView && view === "contributions")
            ? true
            : statusFilter === "ALL" || statusFilter === paymentStatus;
        const matchesCollectedDate =
          view !== "contributions" ||
          memberView ||
          collectedDateFilter === "ALL" ||
          collectedDate === collectedDateFilter;
        const customFilter = obligationTypeFilter.startsWith("CUSTOM:")
          ? [
              ...(data.amountSettings?.customObligationAmounts ?? []),
              ...(data.amountSettings?.customPenaltyAmounts ?? []),
            ].find(
              (custom) =>
                custom.id === obligationTypeFilter.slice("CUSTOM:".length),
            )
          : undefined;
        const matchesType =
          view !== "obligations" ||
          obligationTypeFilter === "ALL" ||
          (customFilter
            ? item.reason?.startsWith(`${customFilter.name}: `)
            : item.type === obligationTypeFilter);
        const matchesSearch = !search || text.includes(search.toLowerCase());
        return (
          (view === "contributions" && !memberView ? true : matchesSearch) &&
          matchesBalance &&
          matchesCollectedDate &&
          matchesType
        );
      }),
    [
      pageObligations,
      search,
      statusFilter,
      collectedDateFilter,
      obligationTypeFilter,
      view,
      memberView,
      pendingRequestsByObligation,
      data.amountSettings,
    ],
  );
  const obligationCategories = useMemo(() => {
    const categories = new Map<
      string,
      {
        id: string;
        type: string;
        reason: string | null;
        createdAt: string;
        dueDate: string;
        amount: string;
        members: Obligation[];
      }
    >();
    for (const item of filtered) {
      // Older one-time obligations predate batch IDs. Rows created together share
      // these fields and the database transaction timestamp, so retain them as a
      // single category when loading those existing records.
      const legacyCreatedAt = item.createdAt ? new Date(item.createdAt) : null;
      if (legacyCreatedAt) legacyCreatedAt.setUTCMilliseconds(0);
      const legacyBatch = legacyCreatedAt
        ? JSON.stringify([
            item.type,
            item.reason,
            item.dueDate,
            item.amount,
            legacyCreatedAt.toISOString(),
          ])
        : item.obligationId;
      const id = item.batchId ?? `legacy:${legacyBatch}`;
      const category = categories.get(id) ?? {
        id,
        type: item.type,
        reason: item.reason,
        createdAt: item.createdAt ?? item.dueDate,
        dueDate: item.dueDate,
        amount: item.amount,
        members: [],
      };
      category.members.push(item);
      categories.set(id, category);
    }
    return [...categories.values()];
  }, [filtered]);
  const contributionCategories = useMemo(() => {
    const categories = new Map<
      string,
      {
        id: string;
        interval: Interval | null;
        customIntervalDays: number | null;
        periodStart: string | null;
        periodEnd: string | null;
        dueDate: string;
        amount: string;
        members: Obligation[];
      }
    >();
    for (const item of filtered) {
      const id =
        item.periodStart && item.periodEnd
          ? JSON.stringify([item.periodStart, item.periodEnd])
          : item.obligationId;
      const category = categories.get(id) ?? {
        id,
        interval: item.scheduleInterval ?? null,
        customIntervalDays: item.scheduleCustomIntervalDays ?? null,
        periodStart: item.periodStart,
        periodEnd: item.periodEnd,
        dueDate: item.dueDate,
        amount: item.amount,
        members: [],
      };
      category.members.push(item);
      categories.set(id, category);
    }
    return [...categories.values()];
  }, [filtered]);
  const totalItems =
    !memberView && view === "obligations"
      ? obligationCategories.length
      : !memberView && view === "contributions"
        ? contributionCategories.length
        : filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const visibleCategories = obligationCategories.slice(
    (page - 1) * pageSize,
    page * pageSize,
  );
  const visibleContributionCategories = contributionCategories.slice(
    (page - 1) * pageSize,
    page * pageSize,
  );
  const contributionPenaltyCategory =
    contributionCategories.find(
      (category) => category.id === contributionPenaltyCategoryId,
    ) ?? null;
  const contributionPenaltyMembers =
    contributionPenaltyCategory?.members.filter(isContributionPenaltyDue) ?? [];
  const filteredContributionPenaltyMembers = contributionPenaltyMembers.filter(
    (item) =>
      `${item.memberName} ${item.memberNumber}`
        .toLocaleLowerCase()
        .includes(contributionPenaltySearch.trim().toLocaleLowerCase()),
  );
  const contributionPenaltyPages = Math.max(
    1,
    Math.ceil(
      filteredContributionPenaltyMembers.length / contributionPenaltyPageSize,
    ),
  );
  const visibleContributionPenaltyMembers =
    filteredContributionPenaltyMembers.slice(
      (contributionPenaltyPage - 1) * contributionPenaltyPageSize,
      contributionPenaltyPage * contributionPenaltyPageSize,
    );
  const selectedContributionPenaltyMembers = contributionPenaltyMembers.filter(
    (item) =>
      selectedContributionPenaltyMemberships.includes(item.membershipId),
  );
  const openObligations = pageObligations.filter(
    (item) => Number(item.outstandingAmount) > 0,
  );
  const paymentObligation =
    openObligations.find((item) => item.obligationId === paymentObligationId) ??
    null;
  const requestableObligations = openObligations.filter(
    (item) => !pendingRequestFor(item),
  );
  const requestObligation =
    requestableObligations.find(
      (item) => item.obligationId === requestObligationId,
    ) ?? null;
  const reviewPaymentObligation = selectedPaymentRequest
    ? (data.obligations.find(
        (item) => item.obligationId === selectedPaymentRequest.obligationId,
      ) ?? null)
    : null;
  const reviewRequestedAmount = Number(selectedPaymentRequest?.amount ?? 0);
  const reviewOutstandingAmount = Number(
    reviewPaymentObligation?.outstandingAmount ?? 0,
  );
  const reviewPaidAmount = Number(
    reviewPaymentObligation?.allocatedAmount ?? 0,
  );
  const reviewAmountExceedsBalance =
    !reviewPaymentObligation ||
    reviewRequestedAmount > reviewOutstandingAmount ||
    reviewOutstandingAmount <= 0;
  const reviewBalanceAfterApproval = Math.max(
    0,
    reviewOutstandingAmount - reviewRequestedAmount,
  );
  const matchingMembers = useMemo(() => {
    const query = memberSearch.trim().toLocaleLowerCase();
    return data.members.filter((member) => {
      const matchesQuery =
        !query ||
        `${member.memberName} ${member.memberNumber}`
          .toLocaleLowerCase()
          .includes(query);
      return matchesQuery;
    });
  }, [data.members, memberSearch]);
  const memberPages = Math.max(
    1,
    Math.ceil(matchingMembers.length / memberPageSize),
  );
  const visibleMembers = matchingMembers.slice(
    (memberPage - 1) * memberPageSize,
    memberPage * memberPageSize,
  );

  async function createObligation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || busy) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    if (!selectedMemberships.length) {
      setError("Select at least one active member.");
      return;
    }
    const parsedType = selectedCustomObligation
      ? "OTHER"
      : String(values.get("type"));
    const parsed = EdirValidation.OneOffObligationCreate.safeParse({
      membershipIds: selectedMemberships,
      type: parsedType,
      ...(selectedCustomObligation
        ? {
            customAmountId: selectedCustomObligation.id,
            customAmountGroup: "OBLIGATION",
          }
        : {}),
      reason: String(values.get("reason")),
      amount: String(values.get("amount")),
      dueDate: String(values.get("dueDate")),
    });
    if (!parsed.success) {
      setError(validationMessage(parsed.error.issues));
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await edirAction(
        tenantId,
        "createObligation",
        workspaceId,
        parsed.data,
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setNotice(
        `Penalty Fee recorded for ${selectedMemberships.length} member${selectedMemberships.length === 1 ? "" : "s"}.`,
      );
      setDialog(null);
      router.refresh();
    } catch {
      setError("We couldn't record this Penalty Fee. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || busy) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const obligationId = String(values.get("obligationId"));
    const selected = openObligations.find(
      (item) => item.obligationId === obligationId,
    );
    if (!selected) {
      setError("Choose a record with an outstanding balance.");
      return;
    }
    const paidAtValue = String(values.get("paidAt"));
    const parsed = EdirValidation.ContributionPaymentCreate.safeParse({
      membershipId: selected.membershipId,
      obligationId,
      amount: String(values.get("amount")),
      currency: selected.currency,
      paymentMethod,
      paidAt: paidAtValue ? new Date(paidAtValue).toISOString() : "",
      externalReference: String(values.get("externalReference") ?? "").trim(),
      ...(evidenceFileId ? { evidenceFileId } : {}),
    });
    if (!parsed.success) {
      setError(validationMessage(parsed.error.issues));
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await edirAction(
        tenantId,
        "recordContribution",
        workspaceId,
        parsed.data,
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setDialog(null);
      setPaymentObligationId("");
      setNotice(
        view === "contributions"
          ? "Contribution payment recorded."
          : "Penalty Fee payment recorded.",
      );
      router.refresh();
    } catch {
      setError("We couldn't record this contribution. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function assignContributionPenalty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || busy || selectedContributionPenaltyMembers.length === 0)
      return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const parsed = EdirValidation.OneOffObligationCreate.safeParse({
      membershipIds: selectedContributionPenaltyMembers.map(
        (item) => item.membershipId,
      ),
      type: "PENALTY",
      reason: `Late payment penalty for contribution due ${formatDate(selectedContributionPenaltyMembers[0]!.dueDate)}`,
      amount: latePenaltyAmount,
      currency: "ETB",
      dueDate: selectedContributionPenaltyMembers[0]!.dueDate,
    });
    if (!parsed.success) {
      setContributionPenaltyError(validationMessage(parsed.error.issues));
      return;
    }
    setBusy(true);
    setContributionPenaltyError("");
    setNotice("");
    try {
      const result = await edirAction(
        tenantId,
        "createObligation",
        workspaceId,
        parsed.data,
      );
      if (!result.ok) {
        setContributionPenaltyError(result.message);
        return;
      }
      const penalizedCount = selectedContributionPenaltyMembers.length;
      setSelectedContributionPenaltyMemberships([]);
      setContributionPenaltyCategoryId(null);
      setDialog(null);
      setNotice(
        `Penalty assigned to ${penalizedCount} member${penalizedCount === 1 ? "" : "s"}.`,
      );
      router.refresh();
    } catch {
      setContributionPenaltyError(
        "We couldn't assign the contribution penalty. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitMemberPaymentRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/payment-requests`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            obligationId: String(values.get("obligationId")),
            amount: String(values.get("amount")),
            paymentMethod: requestPaymentMethod,
            paidAt: new Date(String(values.get("paidAt"))).toISOString(),
            externalReference: String(
              values.get("externalReference") ?? "",
            ).trim(),
            memberNote: String(values.get("memberNote") ?? "").trim(),
            ...(requestEvidenceFileId
              ? { evidenceFileId: requestEvidenceFileId }
              : {}),
          }),
        },
      );
      if (!response.ok) {
        const result = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(
          result?.message || "Your payment request could not be submitted.",
        );
      }
      setDialog(null);
      setNotice("Payment request sent to your EDIR administrator for review.");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Your payment request could not be submitted.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function reviewMemberPaymentRequest(decision: "APPROVED" | "REJECTED") {
    if (!workspaceId || !selectedPaymentRequest || busy) return;
    const parsed = EdirValidation.PaymentRequestReview.safeParse({
      decision,
      reviewNote: paymentRequestNote.trim(),
    });
    if (!parsed.success) {
      setError(validationMessage(parsed.error.issues));
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await edirAction(
        tenantId,
        "reviewPaymentRequest",
        workspaceId,
        {
          requestId: selectedPaymentRequest.requestId,
          body: parsed.data,
        },
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setDialog(null);
      setSelectedPaymentRequest(null);
      setPaymentRequestNote("");
      setNotice(
        decision === "APPROVED"
          ? "Payment request approved and recorded."
          : "Payment request rejected.",
      );
      router.refresh();
    } catch {
      setError("We couldn't review this payment request. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submitCoordinatorAssignments(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    if (!coordinatorAssignment || !selectedCoordinatorCandidates.length || busy)
      return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/activities/${encodeURIComponent(coordinatorAssignment.assignmentId)}/members`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            membershipIds: selectedCoordinatorCandidates,
          }),
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        message?: string;
        assignedCount?: number;
      } | null;
      if (!response.ok)
        throw new Error(
          payload?.message || "Members could not be assigned to this activity.",
        );
      setNotice(
        `${payload?.assignedCount ?? selectedCoordinatorCandidates.length} members assigned to the activity.`,
      );
      setSelectedCoordinatorCandidates([]);
      setDialog(null);
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Members could not be assigned to this activity.",
      );
    } finally {
      setBusy(false);
    }
  }

  function beginPaymentRequestReview(request: PaymentRequest) {
    setSelectedPaymentRequest(request);
    setPaymentRequestNote("");
    setDialog("review-payment-request");
  }

  function renderObligationRow(item: Obligation, grouped = false) {
    const selected = selectedObligation?.obligationId === item.obligationId;
    const pendingRequest = pendingRequestFor(item);
    const paymentStatus = paymentStatusFor(item);
    return (
      <tr
        key={item.obligationId}
        className="edir-finance-selectable-row"
        role="button"
        tabIndex={0}
        aria-label={`View ${obligationTypeName(item.type, item.reason)} details`}
        aria-expanded={selected}
        onClick={() => setSelectedObligation(item)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setSelectedObligation(item);
          }
        }}
      >
        {!memberView && (
          <td className="edir-finance-member-cell">
            <strong>#{item.memberNumber}</strong>
            <span>{item.memberName}</span>
          </td>
        )}
        {memberView && <td>{item.workspaceName}</td>}
        {!grouped && (
          <>
            <td>
              <strong>{obligationTypeName(item.type, item.reason)}</strong>
            </td>
            <td>{formatDate(item.dueDate)}</td>
          </>
        )}
        <td>{formatETB(item.amount)}</td>
        <td>{paidDate(item)}</td>
        <td>
          <span
            className={`edir-finance-status ${paymentStatus === "PAID" ? "is-paid" : paymentStatus === "PARTIAL" ? "is-partial" : "is-open"}`}
          >
            {paymentStatusLabel(paymentStatus)}
          </span>
        </td>
      </tr>
    );
  }

  return (
    <div className="edir-finance-page" aria-busy={busy}>
      {error && <Notice tone="error">{error}</Notice>}
      {notice && (
        <Notice tone="success" onDismiss={() => setNotice("")}>
          {notice}
        </Notice>
      )}
      {standalonePage === "assigned-activities" && (
        <SectionCard title="Duty Rotation">
          {data.eventAssistanceLoadError && (
            <p role="alert" className="ui-form-error">
              Assigned activities could not be loaded. Refresh the page and try
              again.
            </p>
          )}
          <DataTable caption="Duty Rotation">
            <thead>
              <tr>
                <th>EDIR</th>
                <th>Affected household</th>
                <th>Person affected</th>
                <th>Activity</th>
                <th>Role</th>
                <th>Date and time</th>
                <th>Note</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {(data.eventAssistance ?? [])
                .slice(
                  (activityPage - 1) * activityPageSize,
                  activityPage * activityPageSize,
                )
                .map((item) => (
                  <tr key={item.assignmentId}>
                    <td>{item.workspaceName}</td>
                    <td>{item.affectedHousehold}</td>
                    <td>{item.subjectName}</td>
                    <td>
                      {item.activityType.replaceAll("_", " ").toLowerCase()}
                    </td>
                    <td>
                      {item.assignmentRole === "COORDINATOR"
                        ? "Coordinator"
                        : "Member"}
                    </td>
                    <td>
                      {item.scheduledDate
                        ? new Date(item.scheduledDate).toLocaleString()
                        : "-"}
                    </td>
                    <td>{item.note || "-"}</td>
                    <td>
                      {item.assignmentRole === "COORDINATOR" && (
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            setCoordinatorAssignment(item);
                            setCoordinatorCandidateQuery("");
                            setCoordinatorCandidatePage(1);
                            setCoordinatorCandidateTotal(0);
                            setCoordinatorCandidates([]);
                            setSelectedCoordinatorCandidates([]);
                            setDialog("coordinator-assign");
                          }}
                        >
                          Assign members
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              {!data.eventAssistanceLoadError &&
                (data.eventAssistance ?? []).length === 0 && (
                  <tr>
                    <td colSpan={8}>
                      No activities have been assigned to you.
                    </td>
                  </tr>
                )}
            </tbody>
          </DataTable>
          {(data.eventAssistance ?? []).length > 0 && (
            <Pagination
              currentPage={activityPage}
              totalPages={Math.max(
                1,
                Math.ceil(
                  (data.eventAssistance ?? []).length / activityPageSize,
                ),
              )}
              totalItems={(data.eventAssistance ?? []).length}
              pageSize={activityPageSize}
              onPageChange={setActivityPage}
              onPageSizeChange={(size) => {
                setActivityPageSize(size);
                setActivityPage(1);
              }}
            />
          )}
        </SectionCard>
      )}
      {dialog === "coordinator-assign" && coordinatorAssignment && (
        <Dialog
          title="Assign members to activity"
          description={`${coordinatorAssignment.activityType.replaceAll("_", " ").toLowerCase()}  -  ${coordinatorAssignment.affectedHousehold}`}
          size="wide"
          busy={busy || coordinatorCandidatesLoading}
          onClose={() => {
            if (!busy) setDialog(null);
          }}
        >
          <form
            className="edir-coordinator-assignment"
            onSubmit={submitCoordinatorAssignments}
          >
            {error && <Notice tone="error">{error}</Notice>}
            <Field id="edir-coordinator-member-search" label="Search members">
              <Input
                id="edir-coordinator-member-search"
                type="search"
                value={coordinatorCandidateQuery}
                onChange={(event) => {
                  setCoordinatorCandidateQuery(event.target.value);
                  setCoordinatorCandidatePage(1);
                }}
                placeholder="Search by member name"
              />
            </Field>
            <p className="ui-muted">
              {selectedCoordinatorCandidates.length} selected - These members
              will report under your coordinator assignment.
            </p>
            <DataTable caption="Select members to assign under the coordinator">
              <thead>
                <tr>
                  <th>Select</th>
                  <th>Member number</th>
                  <th>Member name</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {coordinatorCandidates.map((candidate) => (
                  <tr key={candidate.membershipId}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Assign ${candidate.memberName}`}
                        disabled={candidate.assignmentStatus === "ASSIGNED"}
                        checked={selectedCoordinatorCandidates.includes(
                          candidate.membershipId,
                        )}
                        onChange={(event) =>
                          setSelectedCoordinatorCandidates((current) =>
                            event.target.checked
                              ? [...current, candidate.membershipId]
                              : current.filter(
                                  (id) => id !== candidate.membershipId,
                                ),
                          )
                        }
                      />
                    </td>
                    <td>{candidate.memberNumber}</td>
                    <td>{candidate.memberName}</td>
                    <td>
                      {candidate.assignmentStatus === "ASSIGNED"
                        ? "Assigned"
                        : "Available"}
                    </td>
                  </tr>
                ))}
                {coordinatorCandidates.length === 0 && (
                  <tr>
                    <td colSpan={4}>
                      {coordinatorCandidatesLoading
                        ? "Loading members..."
                        : "No eligible members found."}
                    </td>
                  </tr>
                )}
              </tbody>
            </DataTable>
            {coordinatorCandidateTotal > 0 && (
              <Pagination
                currentPage={coordinatorCandidatePage}
                totalPages={Math.max(
                  1,
                  Math.ceil(coordinatorCandidateTotal / 5),
                )}
                totalItems={coordinatorCandidateTotal}
                pageSize={5}
                pageSizeOptions={[5]}
                onPageChange={setCoordinatorCandidatePage}
                onPageSizeChange={() => setCoordinatorCandidatePage(1)}
              />
            )}
            <div className="ui-dialog-footer">
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => setDialog(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={busy || !selectedCoordinatorCandidates.length}
              >
                {busy ? "Assigning..." : "Assign selected members"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
      {!standalonePage && (
        <SectionCard
          description={
            view === "contributions"
              ? "Scheduled contribution periods and payments."
              : "One-time fees and payment history."
          }
        >
          {pageObligations.length === 0 ? (
            <EmptyState
              title={
                view === "contributions"
                  ? "No contributions recorded"
                  : "No Penalty Fees recorded"
              }
            >
              {view === "contributions"
                ? "Scheduled contributions will appear as collection dates arrive."
                : "No one-time Penalty Fees have been recorded."}
            </EmptyState>
          ) : (
            <>
              {view === "contributions" && !memberView ? (
                <div className="platform-management-toolbar">
                  <DirectoryToolbar
                    idPrefix="edir-contribution-directory"
                    filters={[
                      {
                        id: "collected-date",
                        label: "Collected date",
                        value: collectedDateFilter,
                        onChange: (value) => {
                          setCollectedDateFilter(value);
                          setPage(1);
                        },
                        allValue: "ALL",
                        allLabel: "All collected dates",
                        options: collectedDateOptions.map(([date, label]) => ({
                          value: date,
                          label,
                        })),
                      },
                    ]}
                    onClearFilters={() => {
                      setCollectedDateFilter("ALL");
                      setPage(1);
                    }}
                  />
                </div>
              ) : view === "obligations" ? (
                <div className="platform-management-toolbar">
                  <DirectoryToolbar
                    idPrefix="edir-obligation-directory"
                    search={search}
                    onSearchChange={(value) => {
                      setSearch(value);
                      setPage(1);
                    }}
                    searchPlaceholder="Penalty Fee type, reason, or member"
                    filters={[
                      {
                        id: "obligation-type",
                        label: "Penalty Fee type",
                        value: obligationTypeFilter,
                        onChange: (value) => {
                          setObligationTypeFilter(value);
                          setPage(1);
                        },
                        options: [
                          { value: "PENALTY", label: "Rule violation penalty" },
                          { value: "ACCIDENT", label: "Accident-related cost" },
                          { value: "DONATION", label: "Donation" },
                          { value: "EVENT", label: "Event" },
                          { value: "OTHER", label: "Other" },
                          ...[
                            ...(data.amountSettings?.customPenaltyAmounts ??
                              []),
                            ...(data.amountSettings?.customObligationAmounts ??
                              []),
                          ].map((item) => ({
                            value: `CUSTOM:${item.id}`,
                            label: item.name,
                          })),
                        ],
                        allLabel: "All Penalty Fee types",
                      },
                    ]}
                    action={
                      !memberView && canRecordContributions ? (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={!data.members.length}
                          onClick={() => {
                            setSelectedMemberships([]);
                            setMemberSearch("");
                            setMemberPage(1);
                            setDialog("obligation");
                          }}
                        >
                          Add Penalty Fee
                        </Button>
                      ) : undefined
                    }
                    onClearFilters={() => {
                      setObligationTypeFilter("ALL");
                      setPage(1);
                    }}
                  />
                </div>
              ) : (
                <div className="platform-management-toolbar">
                  <DirectoryToolbar
                    idPrefix="edir-member-contribution-directory"
                    search={search}
                    onSearchChange={(value) => {
                      setSearch(value);
                      setPage(1);
                    }}
                    searchPlaceholder="Member, type, or reason"
                    filters={[
                      {
                        id: "payment-status",
                        label: "Payment status",
                        value: statusFilter,
                        onChange: (value) => {
                          setStatusFilter(value);
                          setPage(1);
                        },
                        options: [
                          { value: "PENDING", label: "Pending" },
                          { value: "UNPAID", label: "Unpaid" },
                          { value: "PARTIAL", label: "Partially paid" },
                          { value: "PAID", label: "Paid" },
                        ],
                        allLabel: "All statuses",
                      },
                    ]}
                    onClearFilters={() => {
                      setStatusFilter("ALL");
                      setPage(1);
                    }}
                  />
                </div>
              )}
              {view === "obligations" && memberView ? (
                <DataTable caption="My EDIR Penalty Fee register">
                  <thead>
                    <tr>
                      <th>EDIR</th>
                      <th>Penalty Fee type</th>
                      <th>Due date</th>
                      <th>Amount (ETB)</th>
                      <th>Paid date</th>
                      <th>Payment status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((item) => renderObligationRow(item))}
                  </tbody>
                </DataTable>
              ) : view === "obligations" ? (
                <DataTable caption="EDIR Penalty Fee register">
                  <thead>
                    <tr>
                      <th>Penalty Fee type</th>
                      <th>Reason</th>
                      <th>Due date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleCategories.map((category) => {
                      const expanded =
                        expandedObligationCategory === category.id;
                      const matchingCategoryMembers = category.members
                        .filter((item) => {
                          const searchText =
                            `${item.memberName} ${item.memberNumber}`.toLowerCase();
                          return (
                            (!categoryMemberSearch ||
                              searchText.includes(
                                categoryMemberSearch.toLowerCase(),
                              )) &&
                            (categoryMemberStatus === "ALL" ||
                              categoryMemberStatus === paymentStatusFor(item))
                          );
                        })
                        .sort((left, right) =>
                          left.memberNumber.localeCompare(
                            right.memberNumber,
                            undefined,
                            { numeric: true },
                          ),
                        );
                      const categoryMemberPages = Math.max(
                        1,
                        Math.ceil(
                          matchingCategoryMembers.length /
                            categoryMemberPageSize,
                        ),
                      );
                      const visibleCategoryMembers =
                        matchingCategoryMembers.slice(
                          (categoryMemberPage - 1) * categoryMemberPageSize,
                          categoryMemberPage * categoryMemberPageSize,
                        );
                      return (
                        <Fragment key={category.id}>
                          <tr
                            className="edir-obligation-category-row"
                            role="button"
                            tabIndex={0}
                            aria-expanded={expanded}
                            aria-label={`${obligationTypeName(category.type, category.reason)}: ${category.reason || "No reason"}; ${category.members.length} members`}
                            onClick={() => {
                              setExpandedObligationCategory(
                                expanded ? null : category.id,
                              );
                              setCategoryMemberSearch("");
                              setCategoryMemberStatus("ALL");
                              setCategoryMemberPage(1);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                setExpandedObligationCategory(
                                  expanded ? null : category.id,
                                );
                                setCategoryMemberSearch("");
                                setCategoryMemberStatus("ALL");
                                setCategoryMemberPage(1);
                              }
                            }}
                          >
                            <td>
                              <span className="edir-obligation-category-toggle">
                                <span aria-hidden="true">
                                  {expanded ? "-" : "+"}
                                </span>
                                <strong>
                                  {obligationTypeName(
                                    category.type,
                                    category.reason,
                                  )}
                                </strong>
                                <small>
                                  {category.members.length.toLocaleString()}{" "}
                                  member
                                  {category.members.length === 1 ? "" : "s"}
                                </small>
                              </span>
                            </td>
                            <td>{category.reason || "-"}</td>
                            <td>{formatDate(category.dueDate)}</td>
                          </tr>
                          {expanded && (
                            <tr className="edir-obligation-expanded-row">
                              <td colSpan={3}>
                                <div className="edir-obligation-assigned-list">
                                  <div className="edir-obligation-assigned-tools">
                                    <Field
                                      id={`edir-category-member-search-${category.id}`}
                                      label="Search assigned members"
                                    >
                                      <Input
                                        id={`edir-category-member-search-${category.id}`}
                                        type="search"
                                        value={categoryMemberSearch}
                                        onChange={(event) => {
                                          setCategoryMemberSearch(
                                            event.target.value,
                                          );
                                          setCategoryMemberPage(1);
                                        }}
                                        placeholder="Search by name or member number"
                                      />
                                    </Field>
                                    <Field
                                      id={`edir-category-member-status-${category.id}`}
                                      label="Payment status"
                                    >
                                      <Select
                                        id={`edir-category-member-status-${category.id}`}
                                        value={categoryMemberStatus}
                                        onChange={(event) => {
                                          setCategoryMemberStatus(
                                            event.target.value,
                                          );
                                          setCategoryMemberPage(1);
                                        }}
                                      >
                                        <option value="ALL">
                                          All statuses
                                        </option>
                                        <option value="PENDING">Pending</option>
                                        <option value="UNPAID">Unpaid</option>
                                        <option value="PARTIAL">
                                          Partially paid
                                        </option>
                                        <option value="PAID">Paid</option>
                                      </Select>
                                    </Field>
                                  </div>
                                  <DataTable caption="Penalty Fee assignments by member">
                                    <thead>
                                      <tr>
                                        <th>Member</th>
                                        <th>Amount (ETB)</th>
                                        <th>Paid date</th>
                                        <th>Payment status</th>
                                        <th>Action</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {visibleCategoryMembers.map((item) => {
                                        const unpaid =
                                          Number(item.outstandingAmount) > 0;
                                        const pendingRequest =
                                          pendingRequestFor(item);
                                        const paymentStatus =
                                          paymentStatusFor(item);
                                        return (
                                          <tr
                                            key={item.obligationId}
                                            className="edir-finance-selectable-row"
                                            role="button"
                                            tabIndex={0}
                                            aria-label={`View ${item.memberName} obligation details`}
                                            onClick={() =>
                                              setSelectedObligation(item)
                                            }
                                            onKeyDown={(event) => {
                                              if (
                                                event.key === "Enter" ||
                                                event.key === " "
                                              ) {
                                                event.preventDefault();
                                                setSelectedObligation(item);
                                              }
                                            }}
                                          >
                                            <td className="edir-finance-member-cell">
                                              <strong>
                                                #{item.memberNumber}
                                              </strong>
                                              <span>{item.memberName}</span>
                                            </td>
                                            <td>{formatETB(item.amount)}</td>
                                            <td>{paidDate(item)}</td>
                                            <td>
                                              <span
                                                className={`edir-finance-status ${paymentStatus === "PAID" ? "is-paid" : paymentStatus === "PARTIAL" ? "is-partial" : "is-open"}`}
                                              >
                                                {paymentStatusLabel(
                                                  paymentStatus,
                                                )}
                                              </span>
                                            </td>
                                            <td>
                                              {!canRecordContributions ? (
                                                "-"
                                              ) : pendingRequest ? (
                                                <Button
                                                  type="button"
                                                  variant="secondary"
                                                  onClick={(event) => {
                                                    event.stopPropagation();
                                                    beginPaymentRequestReview(
                                                      pendingRequest,
                                                    );
                                                  }}
                                                  onKeyDown={(event) =>
                                                    event.stopPropagation()
                                                  }
                                                >
                                                  Review
                                                </Button>
                                              ) : (
                                                <Button
                                                  type="button"
                                                  variant="secondary"
                                                  disabled={!unpaid}
                                                  onClick={(event) => {
                                                    event.stopPropagation();
                                                    setPaymentObligationId(
                                                      item.obligationId,
                                                    );
                                                    setSelectedObligation(null);
                                                    setDialog("payment");
                                                  }}
                                                  onKeyDown={(event) =>
                                                    event.stopPropagation()
                                                  }
                                                >
                                                  Record payment
                                                </Button>
                                              )}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                      {matchingCategoryMembers.length === 0 && (
                                        <tr>
                                          <td colSpan={5}>
                                            No assigned members match these
                                            filters.
                                          </td>
                                        </tr>
                                      )}
                                    </tbody>
                                  </DataTable>
                                  <Pagination
                                    currentPage={categoryMemberPage}
                                    totalPages={categoryMemberPages}
                                    totalItems={matchingCategoryMembers.length}
                                    pageSize={categoryMemberPageSize}
                                    pageSizeOptions={[10, 25, 50, 100]}
                                    onPageChange={setCategoryMemberPage}
                                    onPageSizeChange={(size) => {
                                      setCategoryMemberPageSize(size);
                                      setCategoryMemberPage(1);
                                    }}
                                  />
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </DataTable>
              ) : view === "contributions" && !memberView ? (
                <DataTable caption="EDIR contribution period register">
                  <thead>
                    <tr>
                      <th>Collected date</th>
                      <th>Amount paid (ETB)</th>
                      <th>Paid members</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleContributionCategories.map((category) => {
                      const expanded =
                        expandedContributionCategory === category.id;
                      const matchingCategoryMembers = category.members
                        .filter((item) => {
                          const searchText =
                            `${item.memberName} ${item.memberNumber}`.toLowerCase();
                          return (
                            (!categoryMemberSearch ||
                              searchText.includes(
                                categoryMemberSearch.toLowerCase(),
                              )) &&
                            (categoryMemberStatus === "ALL" ||
                              categoryMemberStatus === paymentStatusFor(item))
                          );
                        })
                        .sort((left, right) =>
                          left.memberNumber.localeCompare(
                            right.memberNumber,
                            undefined,
                            { numeric: true },
                          ),
                        );
                      const categoryMemberPages = Math.max(
                        1,
                        Math.ceil(
                          matchingCategoryMembers.length /
                            categoryMemberPageSize,
                        ),
                      );
                      const visibleCategoryMembers =
                        matchingCategoryMembers.slice(
                          (categoryMemberPage - 1) * categoryMemberPageSize,
                          categoryMemberPage * categoryMemberPageSize,
                        );
                      const interval = category.interval
                        ? intervalName(
                            category.interval,
                            category.customIntervalDays,
                          )
                        : null;
                      return (
                        <Fragment key={category.id}>
                          <tr
                            className="edir-obligation-category-row"
                            role="button"
                            tabIndex={0}
                            aria-expanded={expanded}
                            aria-label={`${interval ? `${interval} contribution` : "Contribution period"}, ${category.members.length} assigned members`}
                            onClick={() => {
                              setExpandedContributionCategory(
                                expanded ? null : category.id,
                              );
                              setCategoryMemberSearch("");
                              setCategoryMemberStatus("ALL");
                              setCategoryMemberPage(1);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                setExpandedContributionCategory(
                                  expanded ? null : category.id,
                                );
                                setCategoryMemberSearch("");
                                setCategoryMemberStatus("ALL");
                                setCategoryMemberPage(1);
                              }
                            }}
                          >
                            <td>
                              <span className="edir-obligation-category-toggle">
                                <span aria-hidden="true">
                                  {expanded ? "-" : "+"}
                                </span>
                                <strong>{formatDate(category.dueDate)}</strong>
                              </span>
                            </td>
                            <td>
                              {formatETB(
                                category.members
                                  .reduce(
                                    (total, item) =>
                                      total + Number(item.allocatedAmount || 0),
                                    0,
                                  )
                                  .toFixed(2),
                              )}
                            </td>
                            <td>
                              {category.members
                                .filter(
                                  (item) => paymentStatusFor(item) === "PAID",
                                )
                                .length.toLocaleString()}
                              /{category.members.length.toLocaleString()}
                            </td>
                          </tr>
                          {expanded && (
                            <tr className="edir-obligation-expanded-row">
                              <td colSpan={3}>
                                <div className="edir-obligation-assigned-list">
                                  <div
                                    className={`edir-obligation-assigned-tools ${!memberView && canRecordContributions ? "has-penalty-action" : ""}`}
                                  >
                                    <Field
                                      id={`edir-contribution-member-search-${category.id}`}
                                      label="Search assigned members"
                                    >
                                      <Input
                                        id={`edir-contribution-member-search-${category.id}`}
                                        type="search"
                                        value={categoryMemberSearch}
                                        onChange={(event) => {
                                          setCategoryMemberSearch(
                                            event.target.value,
                                          );
                                          setCategoryMemberPage(1);
                                        }}
                                        placeholder="Search by name or member number"
                                      />
                                    </Field>
                                    <Field
                                      id={`edir-contribution-member-status-${category.id}`}
                                      label="Payment status"
                                    >
                                      <Select
                                        id={`edir-contribution-member-status-${category.id}`}
                                        value={categoryMemberStatus}
                                        onChange={(event) => {
                                          setCategoryMemberStatus(
                                            event.target.value,
                                          );
                                          setCategoryMemberPage(1);
                                        }}
                                      >
                                        <option value="ALL">
                                          All statuses
                                        </option>
                                        <option value="PENDING">Pending</option>
                                        <option value="UNPAID">Unpaid</option>
                                        <option value="PARTIAL">
                                          Partially paid
                                        </option>
                                        <option value="PAID">Paid</option>
                                      </Select>
                                    </Field>
                                    {!memberView && canRecordContributions && (
                                      <Button
                                        className="edir-contribution-penalty-launch"
                                        type="button"
                                        variant="secondary"
                                        disabled={
                                          !category.members.some(
                                            isContributionPenaltyDue,
                                          )
                                        }
                                        onClick={() => {
                                          setContributionPenaltyCategoryId(
                                            category.id,
                                          );
                                          setSelectedContributionPenaltyMemberships(
                                            [],
                                          );
                                          setContributionPenaltySearch("");
                                          setContributionPenaltyPage(1);
                                          setContributionPenaltyError("");
                                          setDialog("contribution-penalty");
                                        }}
                                      >
                                        Penalize
                                      </Button>
                                    )}
                                  </div>
                                  <DataTable
                                    caption={`${interval ?? "Scheduled"} contribution payments by member`}
                                  >
                                    <thead>
                                      <tr>
                                        <th>Member</th>
                                        <th>Amount (ETB)</th>
                                        <th>Paid date</th>
                                        <th>Payment status</th>
                                        <th>Action</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {visibleCategoryMembers.map((item) => {
                                        const unpaid =
                                          Number(item.outstandingAmount) > 0;
                                        const pendingRequest =
                                          pendingRequestFor(item);
                                        const paymentStatus =
                                          paymentStatusFor(item);
                                        return (
                                          <tr
                                            key={item.obligationId}
                                            className="edir-finance-selectable-row"
                                            role="button"
                                            tabIndex={0}
                                            aria-label={`View ${item.memberName} contribution details`}
                                            onClick={() =>
                                              setSelectedObligation(item)
                                            }
                                            onKeyDown={(event) => {
                                              if (
                                                event.key === "Enter" ||
                                                event.key === " "
                                              ) {
                                                event.preventDefault();
                                                setSelectedObligation(item);
                                              }
                                            }}
                                          >
                                            <td className="edir-finance-member-cell">
                                              <strong>
                                                #{item.memberNumber}
                                              </strong>
                                              <span>{item.memberName}</span>
                                            </td>
                                            <td>{formatETB(item.amount)}</td>
                                            <td>{paidDate(item)}</td>
                                            <td>
                                              <span
                                                className={`edir-finance-status ${paymentStatus === "PAID" ? "is-paid" : paymentStatus === "PARTIAL" ? "is-partial" : "is-open"}`}
                                              >
                                                {paymentStatusLabel(
                                                  paymentStatus,
                                                )}
                                              </span>
                                            </td>
                                            <td>
                                              {pendingRequest ? (
                                                <Button
                                                  type="button"
                                                  variant="secondary"
                                                  onClick={(event) => {
                                                    event.stopPropagation();
                                                    beginPaymentRequestReview(
                                                      pendingRequest,
                                                    );
                                                  }}
                                                  onKeyDown={(event) =>
                                                    event.stopPropagation()
                                                  }
                                                >
                                                  Review
                                                </Button>
                                              ) : (
                                                <Button
                                                  type="button"
                                                  variant="secondary"
                                                  disabled={!unpaid}
                                                  onClick={(event) => {
                                                    event.stopPropagation();
                                                    setPaymentObligationId(
                                                      item.obligationId,
                                                    );
                                                    setSelectedObligation(null);
                                                    setDialog("payment");
                                                  }}
                                                  onKeyDown={(event) =>
                                                    event.stopPropagation()
                                                  }
                                                >
                                                  Record payment
                                                </Button>
                                              )}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                      {matchingCategoryMembers.length === 0 && (
                                        <tr>
                                          <td colSpan={5}>
                                            No assigned members match these
                                            filters.
                                          </td>
                                        </tr>
                                      )}
                                    </tbody>
                                  </DataTable>
                                  {matchingCategoryMembers.length === 0 && (
                                    <p className="ui-muted">
                                      No assigned members match these filters.
                                    </p>
                                  )}
                                  <Pagination
                                    currentPage={categoryMemberPage}
                                    totalPages={categoryMemberPages}
                                    totalItems={matchingCategoryMembers.length}
                                    pageSize={categoryMemberPageSize}
                                    pageSizeOptions={[10, 25, 50, 100]}
                                    onPageChange={setCategoryMemberPage}
                                    onPageSizeChange={(size) => {
                                      setCategoryMemberPageSize(size);
                                      setCategoryMemberPage(1);
                                    }}
                                  />
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </DataTable>
              ) : (
                <DataTable caption="EDIR contribution payments">
                  <thead>
                    <tr>
                      {!memberView && <th>Member</th>}
                      {memberView && <th>EDIR</th>}
                      <th>Contribution</th>
                      <th>Due date</th>
                      <th>Amount (ETB)</th>
                      <th>Paid date</th>
                      <th>Payment status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((item) => renderObligationRow(item))}
                  </tbody>
                </DataTable>
              )}
              <Pagination
                currentPage={page}
                totalPages={totalPages}
                totalItems={totalItems}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
              />
            </>
          )}
        </SectionCard>
      )}
      {dialog === "contribution-penalty" && contributionPenaltyCategory && (
        <Dialog
          title="Penalize unpaid members"
          className="edir-penalty-dialog edir-contribution-penalty-dialog"
          busy={busy}
          onClose={() => {
            if (!busy) {
              setDialog(null);
              setSelectedContributionPenaltyMemberships([]);
              setContributionPenaltySearch("");
              setContributionPenaltyCategoryId(null);
            }
          }}
          size="wide"
        >
          <div className="edir-contribution-penalty-content">
            {contributionPenaltyError && (
              <Notice tone="error">{contributionPenaltyError}</Notice>
            )}
            {contributionPenaltyMembers.length === 0 ? (
              <EmptyState title="No overdue unpaid members">
                There are no unpaid members eligible for a penalty in this
                contribution period.
              </EmptyState>
            ) : (
              <>
                <Field
                  className="edir-contribution-penalty-search"
                  id="edir-contribution-penalty-search"
                  label="Search members"
                >
                  <Input
                    id="edir-contribution-penalty-search"
                    type="search"
                    value={contributionPenaltySearch}
                    onChange={(event) => {
                      setContributionPenaltySearch(event.target.value);
                      setContributionPenaltyPage(1);
                    }}
                    placeholder="Search by member name or index"
                  />
                </Field>
                {filteredContributionPenaltyMembers.length > 0 && (
                  <label className="edir-penalty-select-all">
                    <input
                      type="checkbox"
                      checked={filteredContributionPenaltyMembers.every(
                        (item) =>
                          selectedContributionPenaltyMemberships.includes(
                            item.membershipId,
                          ),
                      )}
                      onChange={(event) =>
                        setSelectedContributionPenaltyMemberships((current) =>
                          event.target.checked
                            ? [
                                ...new Set([
                                  ...current,
                                  ...filteredContributionPenaltyMembers.map(
                                    (item) => item.membershipId,
                                  ),
                                ]),
                              ]
                            : current.filter(
                                (id) =>
                                  !filteredContributionPenaltyMembers.some(
                                    (item) => item.membershipId === id,
                                  ),
                              ),
                        )
                      }
                    />
                    Select all{" "}
                    {filteredContributionPenaltyMembers.length.toLocaleString()}{" "}
                    matching members
                  </label>
                )}
                {filteredContributionPenaltyMembers.length === 0 ? (
                  <EmptyState title="No matching members">
                    Try a different name or index.
                  </EmptyState>
                ) : (
                  <>
                    <DataTable caption="Unpaid members eligible for a contribution penalty">
                      <thead>
                        <tr>
                          <th>Select</th>
                          <th>Index</th>
                          <th>Member</th>
                          <th>Contribution due</th>
                          <th>Unpaid amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleContributionPenaltyMembers.map((item) => (
                          <tr
                            key={item.obligationId}
                            className={
                              selectedContributionPenaltyMemberships.includes(
                                item.membershipId,
                              )
                                ? "is-selected"
                                : undefined
                            }
                          >
                            <td>
                              <input
                                type="checkbox"
                                aria-label={`Select ${item.memberName}`}
                                checked={selectedContributionPenaltyMemberships.includes(
                                  item.membershipId,
                                )}
                                onChange={(event) =>
                                  setSelectedContributionPenaltyMemberships(
                                    (current) =>
                                      event.target.checked
                                        ? [
                                            ...new Set([
                                              ...current,
                                              item.membershipId,
                                            ]),
                                          ]
                                        : current.filter(
                                            (id) => id !== item.membershipId,
                                          ),
                                  )
                                }
                              />
                            </td>
                            <td>{item.memberNumber}</td>
                            <td>{item.memberName}</td>
                            <td>
                              {formatDate(item.dueDate)} - {item.collectionTime}
                            </td>
                            <td>{formatETB(item.outstandingAmount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </DataTable>
                    <Pagination
                      currentPage={contributionPenaltyPage}
                      totalPages={contributionPenaltyPages}
                      totalItems={filteredContributionPenaltyMembers.length}
                      pageSize={contributionPenaltyPageSize}
                      onPageChange={setContributionPenaltyPage}
                      onPageSizeChange={() => setContributionPenaltyPage(1)}
                      pageSizeOptions={[contributionPenaltyPageSize]}
                    />
                  </>
                )}
                {selectedContributionPenaltyMembers.length > 0 && (
                  <form
                    className="ui-form"
                    onSubmit={assignContributionPenalty}
                  >
                    <Field
                      id="edir-contribution-penalty-amount"
                      label="Penalty amount (ETB)"
                      required
                    >
                      <Input
                        id="edir-contribution-penalty-amount"
                        name="penaltyAmount"
                        type="number"
                        value={latePenaltyAmount}
                        readOnly
                        required
                      />
                    </Field>
                    <div className="ui-dialog-footer">
                      <Button
                        type="submit"
                        disabled={
                          busy ||
                          selectedContributionPenaltyMembers.length === 0
                        }
                      >
                        {busy
                          ? "Assigning penalty..."
                          : `Assign penalty to ${selectedContributionPenaltyMembers.length.toLocaleString()} member${selectedContributionPenaltyMembers.length === 1 ? "" : "s"}`}
                      </Button>
                    </div>
                  </form>
                )}
              </>
            )}
          </div>
        </Dialog>
      )}
      {selectedObligation && (
        <Dialog
          title={
            view === "obligations"
              ? "Penalty Fee"
              : obligationTypeName(
                  selectedObligation.type,
                  selectedObligation.reason,
                )
          }
          description={
            memberView
              ? `${selectedObligation.workspaceName ?? "EDIR"}  -  #${selectedObligation.memberNumber}`
              : `#${selectedObligation.memberNumber}  -  ${selectedObligation.memberName}`
          }
          placement="right"
          onClose={() => setSelectedObligation(null)}
        >
          <dl className="ui-config-grid edir-obligation-details">
            <div>
              <dt>
                {view === "obligations"
                  ? "Penalty Fee type"
                  : "Contribution type"}
              </dt>
              <dd>
                {obligationTypeName(
                  selectedObligation.type,
                  selectedObligation.reason,
                )}
              </dd>
            </div>
            <div>
              <dt>Reason</dt>
              <dd>{selectedObligation.reason || "-"}</dd>
            </div>
            <div>
              <dt>Due date</dt>
              <dd>{formatDate(selectedObligation.dueDate)}</dd>
            </div>
            <div>
              <dt>Amount (ETB)</dt>
              <dd>{formatETB(selectedObligation.amount)}</dd>
            </div>
            <div>
              <dt>Payment status</dt>
              <dd>
                {paymentStatusLabel(paymentStatusFor(selectedObligation))}
              </dd>
            </div>
            {Number(selectedObligation.outstandingAmount) > 0 && (
              <div>
                <dt>Remaining amount</dt>
                <dd>{formatETB(selectedObligation.outstandingAmount)}</dd>
              </div>
            )}
            {selectedPendingRequest && (
              <>
                <div>
                  <dt>Amount submitted</dt>
                  <dd>{formatETB(selectedPendingRequest.amount)}</dd>
                </div>
                <div>
                  <dt>Payment method</dt>
                  <dd>
                    {selectedPendingRequest.paymentMethod.replaceAll("_", " ")}
                  </dd>
                </div>
                <div>
                  <dt>Date paid</dt>
                  <dd>{formatDate(selectedPendingRequest.paidAt)}</dd>
                </div>
                {selectedPendingRequest.externalReference && (
                  <div>
                    <dt>Reference</dt>
                    <dd>{selectedPendingRequest.externalReference}</dd>
                  </div>
                )}
                {selectedPendingRequest.memberNote && (
                  <div>
                    <dt>Member note</dt>
                    <dd>{selectedPendingRequest.memberNote}</dd>
                  </div>
                )}
              </>
            )}
          </dl>
          <ObligationPaymentEvidence
            tenantId={tenantId}
            requests={paymentRequests.filter(
              (request) =>
                request.obligationId === selectedObligation.obligationId,
            )}
          />
          <PaymentHistory
            tenantId={tenantId}
            payments={selectedObligation.payments.map((payment) => ({
              amount: payment.amount,
              currency: "ETB",
              date: payment.paidAt,
              method: payment.method,
              reference: payment.reference,
              evidence: payment.evidence,
            }))}
          />
          {!memberView && canRecordContributions && selectedPendingRequest && (
            <div className="ui-dialog-footer">
              <Button
                type="button"
                onClick={() => {
                  setSelectedObligation(null);
                  beginPaymentRequestReview(selectedPendingRequest);
                }}
              >
                Review payment
              </Button>
            </div>
          )}
          {!memberView &&
            canRecordContributions &&
            !selectedPendingRequest &&
            Number(selectedObligation.outstandingAmount) > 0 && (
              <div className="ui-dialog-footer">
                <Button
                  type="button"
                  onClick={() => {
                    setPaymentObligationId(selectedObligation.obligationId);
                    setSelectedObligation(null);
                    setDialog("payment");
                  }}
                >
                  Record payment
                </Button>
              </div>
            )}
          {memberView &&
            requestableObligations.some(
              (item) => item.obligationId === selectedObligation.obligationId,
            ) && (
              <div className="ui-dialog-footer">
                <Button
                  type="button"
                  onClick={() => {
                    setRequestObligationId(selectedObligation.obligationId);
                    setDialog("member-payment-request");
                  }}
                >
                  Submit payment request
                </Button>
              </div>
            )}
        </Dialog>
      )}
      {dialog === "member-payment-request" && (
        <Dialog
          title="Submit payment request"
          description="Report a full or partial payment you have made. You can pay the remaining balance in later installments. Your EDIR administrator will review each request."
          busy={busy}
          onClose={() => !busy && setDialog(null)}
          size="wide"
        >
          <form
            className="edir-finance-form"
            onSubmit={submitMemberPaymentRequest}
          >
            {error && (
              <div className="edir-finance-dialog-message">
                <Notice tone="error">{error}</Notice>
              </div>
            )}
            <input
              type="hidden"
              name="obligationId"
              value={requestObligationId}
            />
            <div className="edir-member-request-obligation">
              <span>
                {view === "contributions"
                  ? "Outstanding contribution"
                  : "Outstanding Penalty Fee"}
              </span>
              {requestObligation ? (
                <>
                  <strong>
                    {typeLabel[requestObligation.type] ??
                      requestObligation.type}
                  </strong>
                  <span>
                    {requestObligation.workspaceName ?? "EDIR"} - Due{" "}
                    {formatDate(requestObligation.dueDate)}
                  </span>
                  <span>
                    Outstanding balance:{" "}
                    {formatETB(requestObligation.outstandingAmount)}
                  </span>
                </>
              ) : (
                <span>
                  This payment record is no longer available for a payment
                  request. Close and refresh the page.
                </span>
              )}
            </div>
            <Field
              id="edir-member-payment-amount"
              label="Amount paid (ETB)"
              hint="Enter any amount up to the outstanding balance. You may pay the rest in another installment."
              required
            >
              <Input
                id="edir-member-payment-amount"
                name="amount"
                required
                inputMode="decimal"
                max={requestObligation?.outstandingAmount}
                pattern="[0-9]+(\.[0-9]{1,4})?"
              />
            </Field>
            <Field
              id="edir-member-payment-method"
              label="Payment method"
              required
            >
              <Select
                id="edir-member-payment-method"
                name="paymentMethod"
                value={requestPaymentMethod}
                onChange={(event) =>
                  setRequestPaymentMethod(event.target.value)
                }
              >
                {paymentMethodOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="edir-member-payment-paid-at" label="Date paid" required>
              <Input
                id="edir-member-payment-paid-at"
                name="paidAt"
                type="datetime-local"
                required
                defaultValue={`${localToday()}T12:00`}
              />
            </Field>
            {/* Cash is handed over in person, so it carries neither a transaction id nor proof. */}
            {isTransfer(requestPaymentMethod) && (
              <>
                <Field
                  id="edir-member-payment-reference"
                  label="Transaction ID"
                >
                  <Input
                    id="edir-member-payment-reference"
                    name="externalReference"
                    maxLength={200}
                    placeholder="e.g. TXN-123456"
                  />
                </Field>
                <EvidenceUpload
                  id="edir-member-payment-evidence"
                  tenantId={tenantId}
                  hint={evidenceHint(requestPaymentMethod)}
                  value={requestEvidenceFileId}
                  disabled={busy}
                  onChange={setRequestEvidenceFileId}
                />
              </>
            )}
            <Field id="edir-member-payment-note" label="Note" optional>
              <Input
                id="edir-member-payment-note"
                name="memberNote"
                maxLength={1000}
                placeholder="Add details for the administrator"
              />
            </Field>
            <div className="edir-finance-dialog-actions">
              <Button type="submit" disabled={busy || !requestObligation}>
                {busy ? "Submitting..." : "Send payment request"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {dialog === "review-payment-request" && selectedPaymentRequest && (
        <Dialog
          title="Review payment request"
          description={`${selectedPaymentRequest.memberName}  -  ${typeLabel[selectedPaymentRequest.type] ?? selectedPaymentRequest.type}`}
          busy={busy}
          onClose={() => !busy && setDialog(null)}
          size="wide"
        >
          <div className="edir-finance-review">
            {error && (
              <div className="edir-finance-dialog-message">
                <Notice tone="error">{error}</Notice>
              </div>
            )}
            <dl className="edir-payment-comparison">
              <div>
                <dt>Obligation total</dt>
                <dd>
                  {reviewPaymentObligation
                    ? formatETB(reviewPaymentObligation.amount)
                    : "Unavailable"}
                </dd>
              </div>
              <div>
                <dt>Paid so far</dt>
                <dd>
                  {reviewPaymentObligation
                    ? formatETB(reviewPaidAmount.toFixed(2))
                    : "-"}
                </dd>
              </div>
              <div>
                <dt>Balance before approval</dt>
                <dd>
                  {reviewPaymentObligation
                    ? formatETB(reviewOutstandingAmount.toFixed(2))
                    : "-"}
                </dd>
              </div>
              <div className="edir-payment-comparison-request">
                <dt>Amount reported as paid</dt>
                <dd>{formatETB(selectedPaymentRequest.amount)}</dd>
              </div>
              <div>
                <dt>Balance after approval</dt>
                <dd>
                  {reviewPaymentObligation
                    ? formatETB(reviewBalanceAfterApproval.toFixed(2))
                    : "-"}
                </dd>
              </div>
            </dl>
            {reviewAmountExceedsBalance && (
              <Notice tone="error">
                The reported payment is greater than the current remaining
                balance. Do not approve it; reject the request or resolve the
                recorded balance first.
              </Notice>
            )}
            <p>
              <strong>Payment method:</strong>{" "}
              {paymentMethodLabel(selectedPaymentRequest.paymentMethod)}
            </p>
            <p>
              <strong>Date paid:</strong>{" "}
              {formatDate(selectedPaymentRequest.paidAt)}
            </p>
            {selectedPaymentRequest.externalReference && (
              <p>
                <strong>Reference:</strong>{" "}
                {selectedPaymentRequest.externalReference}
              </p>
            )}
            {selectedPaymentRequest.memberNote && (
              <p>
                <strong>Member note:</strong>{" "}
                {selectedPaymentRequest.memberNote}
              </p>
            )}
            {selectedPaymentRequest.evidenceFileId && (
              <div className="edir-payment-review-evidence">
                <strong>Evidence</strong>
                <PaymentRequestEvidencePreview
                  tenantId={tenantId}
                  request={selectedPaymentRequest}
                />
              </div>
            )}
            <Field
              id="edir-payment-request-review-note"
              label="Review note"
              optional
            >
              <Input
                id="edir-payment-request-review-note"
                value={paymentRequestNote}
                maxLength={1000}
                onChange={(event) => setPaymentRequestNote(event.target.value)}
                placeholder="Add a note for the member"
              />
            </Field>
            <div className="edir-finance-dialog-actions">
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => void reviewMemberPaymentRequest("REJECTED")}
              >
                Reject
              </Button>
              <Button
                type="button"
                disabled={busy || reviewAmountExceedsBalance}
                onClick={() => void reviewMemberPaymentRequest("APPROVED")}
              >
                {busy ? "Saving..." : "Approve and record payment"}
              </Button>
            </div>
          </div>
        </Dialog>
      )}
      {dialog === "obligation" && (
        <Dialog
          title="Add Penalty Fee"
          description="All active members are selected initially. Unselect members who should not receive this fee."
          busy={busy}
          onClose={() => !busy && setDialog(null)}
          size="wide"
        >
          <form className="edir-finance-form" onSubmit={createObligation}>
            {error && <Notice tone="error">{error}</Notice>}
            <fieldset className="edir-obligation-member-list">
              <legend>
                Members ({selectedMemberships.length.toLocaleString()} of{" "}
                {data.members.length.toLocaleString()} selected)
              </legend>
              <div className="edir-obligation-member-tools">
                <div className="edir-obligation-member-filters">
                  <Field
                    id="edir-obligation-member-search"
                    label="Search members"
                  >
                    <Input
                      id="edir-obligation-member-search"
                      type="search"
                      value={memberSearch}
                      onChange={(event) => {
                        setMemberSearch(event.target.value);
                        setMemberPage(1);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") event.preventDefault();
                      }}
                      autoComplete="off"
                      placeholder="Search by name or member number"
                    />
                  </Field>
                </div>
                <p className="edir-obligation-search-count" aria-live="polite">
                  Showing {matchingMembers.length.toLocaleString()} matching
                  active member{matchingMembers.length === 1 ? "" : "s"}.
                </p>
                <div className="edir-obligation-member-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      setSelectedMemberships(
                        data.members.map((member) => member.membershipId),
                      )
                    }
                  >
                    Select all members
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!matchingMembers.length}
                    onClick={() =>
                      setSelectedMemberships((current) => [
                        ...new Set([
                          ...current,
                          ...matchingMembers.map(
                            (member) => member.membershipId,
                          ),
                        ]),
                      ])
                    }
                  >
                    Select matching
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setSelectedMemberships([])}
                  >
                    Clear selection
                  </Button>
                </div>
              </div>
              {matchingMembers.length === 0 ? (
                <p className="ui-muted">No members match this search.</p>
              ) : (
                <div className="edir-obligation-member-options">
                  {visibleMembers.map((member) => (
                    <label key={member.membershipId}>
                      <input
                        type="checkbox"
                        checked={selectedMembershipSet.has(member.membershipId)}
                        onChange={(event) =>
                          setSelectedMemberships((current) =>
                            event.target.checked
                              ? [...current, member.membershipId]
                              : current.filter(
                                  (id) => id !== member.membershipId,
                                ),
                          )
                        }
                      />{" "}
                      <span>
                        {member.memberName}{" "}
                        <small>#{member.memberNumber}</small>
                      </span>
                    </label>
                  ))}
                </div>
              )}
              <div className="edir-obligation-member-footer">
                <Pagination
                  currentPage={memberPage}
                  totalPages={memberPages}
                  totalItems={matchingMembers.length}
                  pageSize={memberPageSize}
                  pageSizeOptions={[5]}
                  onPageChange={setMemberPage}
                  onPageSizeChange={() => {}}
                />
              </div>
            </fieldset>
            <Field id="edir-obligation-type" label="Penalty Fee type" required>
              <Select
                id="edir-obligation-type"
                name="type"
                value={oneOffType}
                onChange={(event) => setOneOffType(event.target.value)}
              >
                <option value="PENALTY">Penalty Fee</option>
                <option value="ACCIDENT">Accident-related cost</option>
                <option value="DONATION">Donation</option>
                <option value="EVENT">Event</option>
                <option value="OTHER">Other fee</option>
                {(data.amountSettings?.customObligationAmounts ?? []).map(
                  (item) => (
                    <option
                      key={item.id}
                      value={`CUSTOM_OBLIGATION:${item.id}`}
                    >
                      {item.name}
                    </option>
                  ),
                )}
              </Select>
            </Field>
            <Field id="edir-obligation-reason" label="Reason" required>
              <Input
                id="edir-obligation-reason"
                name="reason"
                required
                minLength={3}
                maxLength={1000}
                placeholder="Describe why this fee was recorded"
              />
            </Field>
            <Field id="edir-obligation-amount" label="Amount (ETB)" required>
              <Input
                id="edir-obligation-amount"
                name="amount"
                required
                inputMode="decimal"
                value={fixedOneOffAmount}
                readOnly
              />
            </Field>
            <input type="hidden" name="currency" value="ETB" />
            <Field id="edir-obligation-date" label="Due date" required>
              <Input
                id="edir-obligation-date"
                name="dueDate"
                type="date"
                required
                defaultValue={localToday()}
              />
            </Field>
            {selectedMemberships.length === 0 && (
              <p className="ui-muted">
                Select at least one member to record this fee.
              </p>
            )}
            <div className="edir-finance-dialog-actions">
              <Button
                type="submit"
                disabled={busy || selectedMemberships.length === 0}
              >
                {busy ? "Saving..." : "Record Penalty Fee"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
      {dialog === "payment" && (
        <Dialog
          title={
            view === "contributions"
              ? "Record contribution payment"
              : "Record Penalty Fee payment"
          }
          busy={busy}
          onClose={() => !busy && setDialog(null)}
          size="wide"
        >
          <form className="edir-finance-form" onSubmit={recordPayment}>
            {error && <Notice tone="error">{error}</Notice>}
            <input
              type="hidden"
              name="obligationId"
              value={paymentObligationId}
            />
            <div className="edir-member-request-obligation">
              <span>
                {view === "contributions"
                  ? "Outstanding contribution"
                  : "Outstanding Penalty Fee"}
              </span>
              {paymentObligation ? (
                <>
                  <strong>
                    {paymentObligation.memberName} - #
                    {paymentObligation.memberNumber}
                  </strong>
                  <span>
                    {typeLabel[paymentObligation.type] ??
                      paymentObligation.type}{" "}
                    - Due {formatDate(paymentObligation.dueDate)}
                  </span>
                  <span>
                    Outstanding balance:{" "}
                    {formatETB(paymentObligation.outstandingAmount)}
                  </span>
                </>
              ) : (
                <span>
                  This payment record is no longer available. Close and refresh
                  the page.
                </span>
              )}
            </div>
            <Field
              id="edir-payment-amount"
              label="Amount received (ETB)"
              hint="Enter any amount up to the outstanding balance. You can record the rest later."
              required
            >
              <Input
                id="edir-payment-amount"
                name="amount"
                required
                inputMode="decimal"
                max={paymentObligation?.outstandingAmount}
                pattern="[0-9]+(\.[0-9]{1,4})?"
                defaultValue={paymentInputAmount(
                  paymentObligation?.outstandingAmount,
                )}
              />
            </Field>
            <Field id="edir-payment-method" label="Payment method" required>
              <Select
                id="edir-payment-method"
                name="paymentMethod"
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
              >
                {paymentMethodOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="edir-payment-date" label="Received at" required>
              <Input
                id="edir-payment-date"
                name="paidAt"
                type="datetime-local"
                required
                defaultValue={`${localToday()}T12:00`}
              />
            </Field>
            {isTransfer(paymentMethod) && (
              <>
                <Field id="edir-payment-reference" label="Transaction ID">
                  <Input
                    id="edir-payment-reference"
                    name="externalReference"
                    maxLength={200}
                    placeholder="e.g. TXN-123456"
                  />
                </Field>
                <EvidenceUpload
                  id="edir-payment-evidence"
                  tenantId={tenantId}
                  hint={evidenceHint(paymentMethod)}
                  value={evidenceFileId}
                  disabled={busy}
                  onChange={setEvidenceFileId}
                />
              </>
            )}
            <div className="edir-finance-dialog-actions">
              <Button type="submit" disabled={busy || !paymentObligation}>
                {busy ? "Saving..." : "Record payment"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
