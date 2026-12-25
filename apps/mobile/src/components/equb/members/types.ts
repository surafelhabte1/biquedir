// Equb members - mirrors apps/web/src/features/equb/cycle-participants.tsx.
import type {
  EqubActivationReadiness,
  EqubContributionHistoryItem,
  EqubCycle,
  EqubParticipantDetail,
  EqubParticipantPage,
  EqubParticipation,
} from "../../../../../../packages/contracts/src/equb";
import { translateKey } from "@/i18n/translationUtil";
import { useTenantStore } from "@/src/store/tenant.store";
import en from "@/i18n/locales/en.json";

export type {
  EqubActivationReadiness,
  EqubContributionHistoryItem,
  EqubCycle,
  EqubParticipantDetail,
  EqubParticipantPage,
  EqubParticipation,
};

export type MembersScope = { tenantId: string; workspaceId: string; cycleId: string };

export function cycleCapacityState(
  readiness: Partial<EqubActivationReadiness>,
  cycle: EqubCycle,
) {
  const maximumPositions =
    readiness.maximumPositions ?? cycle.snapshot.rules.memberCapacity;
  const positionsFull =
    maximumPositions != null &&
    (readiness.positionCount ?? 0) >= maximumPositions;
  const participantLimit =
    readiness.maximumParticipants != null &&
    (readiness.participantCount ?? 0) >= readiness.maximumParticipants;
  return {
    full: positionsFull || participantLimit,
    maximumPositions,
    maximumParticipants: readiness.maximumParticipants,
    positionsFull,
  };
}

/** What the typed phone number already is: the first step of adding a member. */
export type MemberResolution = {
  status: "IN_TENANT" | "ACCOUNT_ELSEWHERE" | "NEW";
  phone: string;
  /** Already holds a position in this cycle, which makes adding a dead end. */
  alreadyEnrolled?: boolean;
  enrolledLabel?: string | null;
  user?: {
    userId: string;
    givenName: string | null;
    fatherName: string | null;
    grandfatherName: string | null;
    phone: string | null;
    alternatePhone: string | null;
    email: string | null;
  };
};

export const roleOptions = ["Member", "Collector", "Secretary", "Chairperson"].map((role) => ({
  value: role,
  label: role,
}));

// Same values as packages/validation IdentifierTypeSchema.
export const identifierTypes = ["National ID", "Driver licence", "Passport"];
export const identifierOptions = [
  { value: "", label: translateKey(en.equb.members.none) },
  ...identifierTypes.map((type) => ({ value: type, label: type })),
];

export const memberStatusOptions = [
  { value: "ACTIVE", label: translateKey(en.common.active, "common.active") },
  { value: "INACTIVE", label: translateKey(en.common.inactive, "common.inactive") },
];

export const payoutStatusOptions = [
  { value: "NOT_SCHEDULED", label: translateKey(en.equb.members.notScheduled) },
  { value: "ORDER_ASSIGNED", label: translateKey(en.equb.members.orderAssigned) },
  { value: "AUTHORIZED", label: translateKey(en.equb.members.authorized) },
  { value: "PARTIALLY_PAID", label: translateKey(en.edir.contributions.partiallyPaid) },
  { value: "PAID", label: translateKey(en.edir.contributions.paid3) },
];

const finishedStatuses = ["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"];
export const isCycleFinished = (cycle: EqubCycle) =>
  finishedStatuses.includes(cycle.lifecycleStatus);

/** Adding and editing members needs enroll access plus a way to see or create people. */
/** True when the signed-in user is this organization's chairperson. */
export function isChairperson() {
  return useTenantStore.getState().tenant?.role?.toUpperCase() === "CHAIRPERSON";
}

/** Adding, importing and editing members is for the chairperson only. */
export function canManageMembers(
  actions: { createParticipants: boolean; readPersons: boolean; createPersons: boolean },
  cycle: EqubCycle,
) {
  return (
    isChairperson() &&
    actions.createParticipants &&
    (actions.readPersons || actions.createPersons) &&
    !isCycleFinished(cycle)
  );
}

/* ── Saving plan ─────────────────────────────────────────────── */

/** One full saving takes one position; "shared" splits a single position. */
export type SavingChoice = "1" | "2" | "3" | "custom" | "shared";

export const savingOptions: { value: SavingChoice; label: string }[] = [
  { value: "1", label: translateKey(en.equb.members["1FullSaving"]) },
  { value: "2", label: translateKey(en.equb.members.double, "equb.members.double") },
  { value: "3", label: translateKey(en.equb.members.triple, "equb.members.triple") },
  { value: "custom", label: translateKey(en.equb.members.custom, "equb.members.custom") },
  { value: "shared", label: translateKey(en.equb.members.sharedWithOthers) },
];

export type ShareHolderDraft = { name: string; share: string };

/** Everything that decides how much a member saves and which positions they hold. */
export type SavingPlan = {
  choice: SavingChoice;
  /** Number of full savings for "custom". */
  count: string;
  /** This member's part of a shared position. */
  holderShare: string;
  shareHolders: ShareHolderDraft[];
  /** Chosen position numbers (add form), or the one wanted position (edit form). */
  positions: number[];
};

export const emptySavingPlan: SavingPlan = {
  choice: "1",
  count: "4",
  holderShare: "1",
  shareHolders: [],
  positions: [],
};

export const isShared = (plan: SavingPlan) => plan.choice === "shared";

export function positionCountOf(plan: SavingPlan) {
  if (plan.choice === "shared") return 1;
  if (plan.choice === "custom") return Math.max(1, Math.min(20, Number(plan.count) || 1));
  return Number(plan.choice);
}

// Shares are counted in ten-thousandths of one full saving, so they add up exactly.
const SHARE_PARTS = 10000;
const toParts = (value: string | number) => Math.round(Number(value || 0) * SHARE_PARTS);
export const fromParts = (parts: number) => (parts / SHARE_PARTS).toFixed(4);

/** What is left of a shared position after the holder and share holders. */
export function remainingParts(plan: SavingPlan) {
  return (
    SHARE_PARTS -
    toParts(plan.holderShare) -
    plan.shareHolders.reduce((total, row) => total + toParts(row.share), 0)
  );
}

export function sharesMessage(plan: SavingPlan) {
  const left = remainingParts(plan);
  if (left === 0) return { ok: true, text: "Shares add up to one full saving." };
  if (left > 0) return { ok: false, text: `${fromParts(left)} of this position is still unassigned.` };
  return { ok: false, text: `The shares add up to ${fromParts(SHARE_PARTS - left)}; they must add up to 1.0000.` };
}

/* ── Participation helpers ───────────────────────────────────── */

/** Every position number a member holds, not just the one on the row. */
export function ownPositions(row: EqubParticipation) {
  return (row.positions ?? String(row.participationNo))
    .split(",")
    .map((part) => Number(part.trim()))
    .filter(Boolean);
}

export const heldPositionCount = (row: EqubParticipation) =>
  row.positions ? row.positions.split(",").filter((part) => part.trim()).length : 1;

export const isSharedPosition = (row: EqubParticipation) =>
  (row.shareHolders?.length ?? 0) > 0 || (row.contributionFraction ?? 1) !== 1;

export function positionsLabel(row: EqubParticipation) {
  const held = row.positions ?? String(row.participationNo);
  return isSharedPosition(row) ? `${held} (shared)` : held;
}

/** Starts the saving plan from a member's real saving and positions. */
export function savingPlanOf(row: EqubParticipation): SavingPlan {
  const shared = isSharedPosition(row);
  const held = heldPositionCount(row);
  return {
    choice: shared ? "shared" : held > 3 ? "custom" : (String(held) as SavingChoice),
    count: String(Math.max(4, held)),
    holderShare: String(row.contributionFraction ?? 1),
    shareHolders: (row.shareHolders ?? []).map((holder) => ({
      name: holder.personName ?? "Share holder",
      share: String(holder.contributionFraction),
    })),
    positions: [row.participationNo],
  };
}

export const formatShare = (value: number) => Number(value).toFixed(2);

export function formatAmount(value?: string | number, currency = "ETB") {
  return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(value ?? 0));
}

/** What a member puts in each round: one or more full savings, or part of one. */
export function savingLabel(row: EqubParticipation, cycle: EqubCycle) {
  const perShare = Number(cycle.snapshot.rules.contributionAmount || 0);
  const share = row.contributionFraction ?? 1;
  return formatAmount(perShare * heldPositionCount(row) * share, row.currency ?? cycle.snapshot.rules.currency);
}

/** Maps every position number in the cycle to the active member holding it. */
export function positionHolders(rows: EqubParticipation[]) {
  const held = new Map<number, { name: string; userId: string }>();
  for (const row of rows) {
    if (row.currentStatus !== "ACTIVE") continue;
    for (const no of ownPositions(row)) {
      held.set(no, { name: row.personName ?? "another member", userId: row.userId });
    }
  }
  return held;
}

export const toE164 = (localDigits: string) =>
  `+251${localDigits.replace(/\D/g, "").replace(/^251/, "").replace(/^0/, "")}`;

export const resolvedName = (resolution: MemberResolution) =>
  [resolution.user?.givenName, resolution.user?.fatherName, resolution.user?.grandfatherName]
    .filter(Boolean)
    .join(" ") ||
  resolution.phone ||
  "This member";
