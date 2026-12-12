"use client"; import { useT } from "../../i18n/client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { EqubCycle, EqubParticipation, EqubParticipantPage, EqubShareHolder, EqubActivationReadiness } from "../../../../../packages/contracts/src/equb/index";
import type { PersonIdentity } from "../../../../../packages/contracts/src/platform/person";
import { PlatformValidation } from "../../../../../packages/validation/src/index.js";
import { Button, SectionCard, StatusBadge, DataTable, Notice, EmptyState, LoadingState, Field, Input, Select, DirectoryTable, DirectoryToolbar } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { ConfirmationDialog } from "../../components/ui/confirmation-dialog";
import { EvidenceUpload } from "../../components/ui/evidence-upload";
import { formatDate } from "../../components/ui/format";
import { formErrors } from "../../components/ui/forms";
import { equbRequest } from "./request";
import { apiMessage } from "../../i18n/api-message";

/** One account per human is keyed on the phone number, so adding a member starts
    by asking what that number already is. */
type MemberResolution = {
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

const officerRoleCodes = ["CHAIRPERSON", "SECRETARY", "COLLECTOR"] as const;
const officerRoleLabels: Record<(typeof officerRoleCodes)[number], string> = {
  CHAIRPERSON: "Chairperson",
  SECRETARY: "Secretary",
  COLLECTOR: "Collector",
};

function isOfficerRole(role: string): role is keyof typeof officerRoleLabels {
  return officerRoleCodes.some(code => code === role);
}

function officerRolesOf(member: EqubParticipation) {
  const roles = member.roles?.length
    ? member.roles
    : member.role && member.role !== "Member"
      ? member.role.split(",").map(role => role.trim())
      : [];
  return roles
    .map(role => role.toUpperCase())
    .filter(isOfficerRole);
}

export function CycleParticipants({ tenantId, workspaceId, cycle, actions, refresh }: {
  tenantId: string; workspaceId: string; cycle: EqubCycle; actions: string[]; refresh: () => Promise<void>;
}) { const t = useT();
  const path = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}`;
  const persons = `/api/platform/tenants/${encodeURIComponent(tenantId)}/persons`;
  const [roster, setRoster] = useState<EqubParticipantPage>();
  const [nextRoster, setNextRoster] = useState<EqubParticipantPage>();
  const [memberTab, setMemberTab] = useState<"current" | "next">("current");
  const [nextPageNumber, setNextPageNumber] = useState(1);
  const [nextPageSize, setNextPageSize] = useState(10);
  const [selectionToConfirm, setSelectionToConfirm] = useState<{ row: EqubParticipation; add: boolean }>();
  const [readiness, setReadiness] = useState<EqubActivationReadiness>();
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [payoutFilter, setPayoutFilter] = useState("ALL");
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [activePosition, setActivePosition] = useState<EqubParticipation>();
  const [ownershipTransferOpen, setOwnershipTransferOpen] = useState(false);
  const [transferCandidates, setTransferCandidates] = useState<EqubParticipation[]>([]);
  const [transferParticipationId, setTransferParticipationId] = useState("");
  const [transferPassword, setTransferPassword] = useState("");
  const [dialogMode, setDialogMode] = useState<"details" | "position" | "deactivate" | "edit">();
  const [detailsLoading, setDetailsLoading] = useState(false);
  const detailRequest = useRef(0);
  const [modal, setModal] = useState(false);
  const [pending, setPending] = useState(false), [error, setError] = useState(""), [dialogError, setDialogError] = useState(""), [success, setSuccess] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [coPickerOpen, setCoPickerOpen] = useState(false);
  const [pendingCoShare, setPendingCoShare] = useState("");
  const [pendingCoName, setPendingCoName] = useState("");
  /** What the typed number turned out to be: the first step of adding a member. */
  const [resolved, setResolved] = useState<MemberResolution>();
  const [pickedPositions, setPickedPositions] = useState<number[]>([]);
  const [idPhoto, setIdPhoto] = useState<string | undefined>(undefined);
  const [editCoMembers, setEditCoMembers] = useState<{ personName: string; fraction: number }[]>([]);
  const [shareHolders, setShareHolders] = useState<{ personName: string; fraction: number }[]>([]);
  const [hasCoMember, setHasCoMember] = useState(false);
  const [editHasCoMember, setEditHasCoMember] = useState(false);
  const [savingChoice, setSavingChoice] = useState("1");
  const [positionCount, setPositionCount] = useState(1);
  const [holderShare, setHolderShare] = useState("1");
  const lock = useRef(false);

  async function run(work: () => Promise<void>, inDialog = false) {
    if (lock.current) return;
    lock.current = true; setPending(true); inDialog ? setDialogError("") : setError("");
    try { await work(); } catch (e) { const message = e instanceof Error ? apiMessage(t, e.message) : t("We couldn't complete this action."); inDialog ? setDialogError(message) : setError(message); }
    finally { lock.current = false; setPending(false); }
  }

  async function load() {
    const query = new URLSearchParams({ page: String(pageNumber), pageSize: String(pageSize), search: appliedSearch, status: statusFilter, payoutStatus: payoutFilter });
    const nextQuery = new URLSearchParams({ page: String(nextPageNumber), pageSize: String(nextPageSize), search: "", status: "ALL", payoutStatus: "ALL" });
    const [page, ready, next] = await Promise.all([
      equbRequest<EqubParticipantPage>(`${path}/participants?${query}`),
      equbRequest<EqubActivationReadiness>(`${path}/activation-readiness`),
      equbRequest<EqubParticipantPage>(`${path}/participants/next-cycle?${nextQuery}`),
    ]);
    setRoster(page);
    setReadiness(ready);
    setNextRoster(next);
  }

  function closeOwnershipTransfer() {
    setOwnershipTransferOpen(false);
    setTransferCandidates([]);
    setTransferParticipationId("");
    setTransferPassword("");
    setDialogError("");
  }

  async function openOwnershipTransfer() {
    setDialogError("");
    setOwnershipTransferOpen(true);
    await run(async () => {
      const members: EqubParticipation[] = [];
      let totalItems = Number.POSITIVE_INFINITY;
      for (let page = 1; members.length < totalItems; page += 1) {
        const query = new URLSearchParams({
          page: String(page),
          pageSize: "100",
          search: "",
          status: "ACTIVE",
          payoutStatus: "ALL",
        });
        const result = await equbRequest<EqubParticipantPage>(`${path}/participants?${query}`);
        totalItems = result.totalItems;
        members.push(...result.items);
        if (!result.items.length) break;
      }
      const uniqueCandidates = new Map<string, EqubParticipation>();
      for (const member of members) {
        if (!officerRolesOf(member).includes("CHAIRPERSON") && !uniqueCandidates.has(member.userId)) {
          uniqueCandidates.set(member.userId, member);
        }
      }
      setTransferCandidates([...uniqueCandidates.values()]);
    }, true);
  }

  async function transferOwnership(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!transferParticipationId || !transferPassword) return;
    await run(async () => {
      await equbRequest(`${path}/ownership/transfer`, {
        participationId: transferParticipationId,
        password: transferPassword,
      }, "POST");
      closeOwnershipTransfer();
      setSuccess(t("Ownership transferred. The new Chairperson will be notified by SMS."));
      await load();
    }, true);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => { void run(() => load()); }, [path, cycle.lifecycleStatus, pageNumber, pageSize, appliedSearch, statusFilter, payoutFilter, nextPageNumber, nextPageSize]);
  useEffect(() => {
    if (roster && !roster.selectionWindowOpen && memberTab === "next") setMemberTab("current");
  }, [roster?.selectionWindowOpen, memberTab]);


  function close() {
    setModal(false); setErrors({}); setDialogError(""); setShareHolders([]);
    setCoPickerOpen(false); setPendingCoShare(""); setPendingCoName(""); setHasCoMember(false);
    setSavingChoice("1"); setResolved(undefined); setPickedPositions([]);
    setPositionCount(1); setHolderShare("1"); setIdPhoto(undefined);
  }

  // Register a brand-new member (create the Person) and enroll them in one step, auto-assigning the next position.
  /** Step one: find out whether this number already has an account. */
  async function lookupPhone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length) return;
    const phone = String(new FormData(form).get("phone") ?? "").trim();
    await run(async () => {
      const result = await equbRequest<MemberResolution>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/members/resolve/equb`,
        { phone, scopeId: cycle.equbCycleId },
      );
      setResolved(result);
    }, true);
  }

  async function registerMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length) { form.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)?.focus(); return; }
    const data = new FormData(form);
    const needed = hasCoMember ? 1 : positionCount;
    if (pickedPositions.length !== needed) {
      setErrors({ "register-positions": needed === 1
        ? t("Choose a position for this member.")
        : `Choose ${needed} positions for this member.` });
      return;
    }
    const fullName = String(data.get("name") ?? "").trim();
    const parts = fullName.split(/\s+/).filter(Boolean);
    const [givenName, fatherName, grandfatherName] = [parts[0], parts[1], parts.slice(2).join(" ") || undefined];
    const phone = String(data.get("phone") ?? "").trim();
    const alternatePhone = String(data.get("alternatePhone") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const identityType = String(data.get("identityType") ?? "").trim();
    const identityValue = String(data.get("identityValue") ?? "").trim();
    if (Boolean(identityType) !== Boolean(identityValue)) {
      setErrors({ "register-identityValue": t("Give both the identifier type and its value, or neither.") });
      return;
    }
    const role = String(data.get("role") ?? "Member").trim();
    await run(async () => {
      // An existing account is referenced rather than created again: creating it
      // would collide with the one-account-per-number rule and stop here.
      const person = resolved?.user
        ? { userId: resolved.user.userId }
        : await equbRequest<PersonIdentity>(persons, {
            givenName, ...(fatherName ? { fatherName } : {}), ...(grandfatherName ? { grandfatherName } : {}),
            ...(phone ? { phone } : {}), ...(alternatePhone ? { alternatePhone } : {}),
            ...(email ? { email } : {}),
            ...(identityType && identityValue ? { identityType, identityValue } : {}),
          });
      const enrolled = await equbRequest<EqubParticipation>(`${path}/participants`, {
        userId: person.userId,
        ...(pickedPositions.length
          ? { participationNos: [...pickedPositions].sort((a, b) => a - b) }
          : {}),
        positionCount: hasCoMember ? 1 : positionCount,
        contributionFraction: hasCoMember ? Number(holderShare) : 1,
        ...(shareHolders.length ? { shareHolders: shareHolders.map(c => ({ name: c.personName, contributionFraction: c.fraction })) } : {}),
      });
      const emailChanged = Boolean(resolved?.user) && email !== (resolved?.user?.email ?? "");
      if ((role && role !== "Member") || emailChanged) {
        // For an existing account, keep their current name/phone (don't blank them).
        const applyName = fullName || resolvedName;
        const applyPhone = phone || resolved?.phone || "";
        await equbRequest(`${path}/participants/${encodeURIComponent(enrolled.cycleParticipationId)}/profile`, {
          name: applyName,
          phone: applyPhone,
          ...(alternatePhone ? { alternatePhone } : {}),
          ...(emailChanged ? { email } : {}),
          ...(role && role !== "Member" ? { role } : {}),
        }, "PUT");
      }
      close(); setSuccess(t("Member registered and enrolled in this cycle.")); await load();
    }, true);
  }
  function closePositionDialog() { detailRequest.current += 1; setDetailsLoading(false); setDialogMode(undefined); setActivePosition(undefined); setDialogError(""); setErrors({}); setCoPickerOpen(false); setPendingCoShare(""); setPendingCoName(""); setEditHasCoMember(false); setEditCoMembers([]); }

  async function openDetails(position: EqubParticipation) {
    const requestId = ++detailRequest.current;
    setActivePosition(position);
    setDialogMode("details");
    setDetailsLoading(true);
    try {
      const detail = await equbRequest<EqubParticipation>(
        `${path}/participants/${encodeURIComponent(position.cycleParticipationId)}`
      );
      if (detailRequest.current === requestId) setActivePosition(detail);
    } catch {
      if (detailRequest.current === requestId) setError(t("Could not load member details."));
    } finally {
      if (detailRequest.current === requestId) setDetailsLoading(false);
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, invalid = formErrors(form); setErrors(invalid);
    if (Object.keys(invalid).length || !activePosition) return;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const alternatePhone = String(data.get("alternatePhone") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const roles = data.getAll("roles").map(role => String(role).trim().toUpperCase());
    await run(async () => {
      const profileResult = await equbRequest<{ phoneVerificationRequired?: boolean }>(
        `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/profile`,
        {
          name, phone, alternatePhone, email,
          ...(activePosition.roleEditable === false ? {} : { roles }),
          identityType: String(data.get("identityType") ?? "").trim(),
          identityValue: String(data.get("identityValue") ?? "").trim(),
        },
        "PUT"
      );
      // The position grid pre-selects the member's current numbers; a newly ticked
      // free slot is the swap target (the existing endpoint moves this one row).
      const wantedPosition = pickedPositions.find(no => !ownPositions(activePosition).includes(no)) ?? 0;
      if (canEdit && wantedPosition && !ownPositions(activePosition).includes(wantedPosition)) {
        await equbRequest(
          `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/position`,
          { participationNo: wantedPosition },
          "PUT"
        );
      }
      const heldNow = heldPositionCount(activePosition);
      const wasShared = (activePosition.contributionFraction ?? 1) !== 1
        || (activePosition.shareHolders ?? []).length > 0;
      if (canEdit && editHasCoMember) {
        // The holder's share and every share holder go together, so neither waits on
        // the other to leave room.
        await equbRequest(
          `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/shares`,
          {
            contributionFraction: Number(holderShare || 1),
            shareHolders: editCoMembers.map(co => ({ name: co.personName, contributionFraction: co.fraction })),
          },
          "PUT"
        );
      } else if (canEdit && wasShared) {
        // Leaving a shared position means taking it in full again.
        await equbRequest(
          `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/shares`,
          { contributionFraction: 1, shareHolders: [] },
          "PUT"
        );
      }
      if (canEdit && !editHasCoMember && positionCount !== heldNow) {
        await equbRequest(
          `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/positions`,
          { positionCount },
          "PUT"
        );
      }
      closePositionDialog(); setSuccess(profileResult?.phoneVerificationRequired
        ? t("Member profile updated. The member must verify the new phone number with an SMS code and set a new password before signing in.")
        : t("Member profile updated.")); await load();
    }, true);
  }

  async function reactivate() {
    if (!activePosition) return;
    await run(async () => {
      await equbRequest(
        `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/reactivate`,
        {},
        "PUT",
      );
      closePositionDialog(); setSuccess(t("Member activated.")); await load();
    }, true);
  }

  async function deactivate() {
    if (!activePosition) return;
    await run(async () => {
      const result = await equbRequest<{ returnAmount: string; currency: string }>(
        `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}`, undefined, "DELETE",
      );
      const amount = new Intl.NumberFormat("en-ET", { style: "currency", currency: result.currency || "ETB" }).format(Number(result.returnAmount) || 0);
      closePositionDialog();
      setSuccess(Number(result.returnAmount) > 0 ? t("Member left. {amount} is due in Payouts.", { amount }) : t("Member left. No savings are due back."));
      await load();
    }, true);
  }

  async function setContinue(cycleParticipationId: string, next: boolean) {
    await run(async () => {
      const result = await equbRequest<{ changed?: boolean }>(
        `${path}/participants/${encodeURIComponent(cycleParticipationId)}/continue`,
        { continue: next },
        "PUT",
      );
      setSelectionToConfirm(undefined);
      if (result.changed !== false) setSuccess(next ? t("Member added to the next EQUB registration list.") : t("Member removed from the next EQUB registration list."));
      await load();
    });
  }

  async function removeMember() {
    if (!activePosition) return;
    await run(async () => {
      await equbRequest(
        `${path}/participants/${encodeURIComponent(activePosition.cycleParticipationId)}/remove`,
        {},
        "POST",
      );
      closePositionDialog(); setSuccess("Member removed from this cycle."); await load();
    }, true);
  }

  const enabledOfficerRoles = (cycle.snapshot?.rules?.officerRoles ?? officerRoleCodes).map(r => String(r).toUpperCase());
  const editableOfficerRoles = activePosition
    ? officerRoleCodes.filter(role => enabledOfficerRoles.includes(role) || officerRolesOf(activePosition).includes(role))
    : officerRoleCodes.filter(role => enabledOfficerRoles.includes(role));
  const hasEnrollPermission = actions.includes("EQUB_PARTICIPATION_CREATE") && (actions.includes("PERSON_READ") || actions.includes("PERSON_CREATE"));
  const isCycleFinished = ["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"].includes(cycle.lifecycleStatus);
  const canAddMember = hasEnrollPermission && !isCycleFinished;
  // Stop adding once every position is taken. positionCount = active positions held;
  // maximumPositions = the cycle's max. The server enforces this too.
  const maxPositions = readiness?.maximumPositions ?? cycle.snapshot.rules.memberCapacity;
  const cycleFull = maxPositions !== undefined && (readiness?.positionCount ?? 0) >= maxPositions;
  const participantLimitReached = readiness?.maximumParticipants != null
    && (readiness.participantCount ?? 0) >= readiness.maximumParticipants;
  const canEnroll = cycle.lifecycleStatus === "READY" && hasEnrollPermission;
  const canEdit = hasEnrollPermission && !isCycleFinished;
  // One full saving earns one position, so a member saving N full savings takes N positions.
  const savingOptions = [
    { value: "1", label: "1 full saving" },
    { value: "2", label: t("Double") },
    { value: "3", label: t("Triple") },
    { value: "custom", label: t("Custom") },
    { value: "shared", label: t("Shared with others") },
  ];

  /** Which of the three controls the saving select is currently showing. */
  function savingChoiceOf(count: number, shared: boolean) {
    if (shared) return "shared";
    return count > 3 ? "custom" : String(count);
  }

  /** The saving choice decides both how many positions are taken and whether the
      position is split, so one control sets both instead of a separate checkbox. */
  function chooseSaving(value: string, forEdit = false) {
    const setShared = forEdit ? setEditHasCoMember : setHasCoMember;
    if (value === "shared") {
      setShared(true);
      setSavingChoice("shared");
      setPositionCount(1);
      setHolderShare("0.5");
      return;
    }
    setShared(false);
    setShareHolders([]);
    setCoPickerOpen(false);
    setPendingCoShare("");
    setHolderShare("1");
    setSavingChoice(value);
    setPickedPositions([]);
    // Custom keeps its own number; the named choices set it directly.
    if (value !== "custom") setPositionCount(Number(value));
    else setPositionCount(current => (current > 3 ? current : 4));
  }
  // A share is a portion of a single position; shares on a position must total one.
  /** One full saving, counted in the ten-thousandths a share is stored in. */
  const SHARE_PARTS = 10000;
  const toParts = (value: string | number) => Math.round(Number(value || 0) * SHARE_PARTS);
  const fromParts = (parts: number) => (parts / SHARE_PARTS).toFixed(4);

  /** What is left of the position, exact to the last place it can hold. */
  function remainingParts(holder: string | number, others: Array<{ fraction: number }>) {
    return SHARE_PARTS - toParts(holder) - others.reduce((total, row) => total + toParts(row.fraction), 0);
  }

  const leftParts = hasCoMember ? remainingParts(holderShare, shareHolders) : 0;
  const remainingShare = leftParts / SHARE_PARTS;
  // Exactly one full saving, not near enough to it.
  const sharesComplete = leftParts === 0;

  /** Shares read the same way everywhere they appear: as the decimal stored. */
  const formatShare = (value: number) => Number(value).toFixed(2);

  /** Starts the edit dialog from the member's real saving and positions. */
  function openEdit(row: EqubParticipation) {
    const shared = (row.shareHolders ?? []).length > 0 || (row.contributionFraction ?? 1) !== 1;
    const held = heldPositionCount(row);
    setEditHasCoMember(shared);
    setPositionCount(held);
    setSavingChoice(savingChoiceOf(held, shared));
    setHolderShare(String(row.contributionFraction ?? 1));
    setPickedPositions(ownPositions(row));
    setIdPhoto(row.identityValue ?? undefined);
    setDialogMode("edit");
  }

  /** Every position number this member holds, not just the one being edited. */
  function ownPositions(row: EqubParticipation) {
    return (row.positions ?? String(row.participationNo))
      .split(",")
      .map(part => Number(part.trim()))
      .filter(Boolean);
  }

  /** Maps every position number in the cycle to the member holding it. */
  function positionHolders() {
    const held = new Map<number, { name: string; userId: string }>();
    for (const row of roster?.items ?? []) {
      if (row.currentStatus !== "ACTIVE") continue;
      for (const part of (row.positions ?? String(row.participationNo)).split(",")) {
        const no = Number(part.trim());
        if (no) held.set(no, { name: row.personName ?? t("another member"), userId: row.userId });
      }
    }
    return held;
  }

  /** A member holds one or more positions, listed as the numbers they own. */
  const resolvedName = [resolved?.user?.givenName, resolved?.user?.fatherName, resolved?.user?.grandfatherName]
    .filter(Boolean).join(" ") || resolved?.phone || "This member";

  /** A shared position must make exactly one full saving before it can be saved. */
  const editSharesComplete = !editHasCoMember
    || remainingParts(holderShare, editCoMembers) === 0;

  /** Already in this cycle, as reported when the number was resolved. */
  const alreadyInCycle = resolved?.alreadyEnrolled ? resolved : undefined;

  function heldPositionCount(row: EqubParticipation) {
    return row.positions ? row.positions.split(",").filter(part => part.trim()).length : 1;
  }

  function positionsLabel(row: EqubParticipation) {
    const held = row.positions ?? String(row.participationNo);
    const shared = (row.shareHolders?.length ?? 0) > 0 || (row.contributionFraction ?? 1) !== 1;
    return shared ? `${held} (shared)` : held;
  }

  /** What this member puts in each round: a full share, several, or part of one. */
  function savingLabel(row: EqubParticipation) {
    const perShare = Number(cycle.snapshot.rules.contributionAmount || 0);
    const share = row.contributionFraction ?? 1;
    return amount(String(perShare * heldPositionCount(row) * share), row.currency);
  }

  function amount(value?: string, currency = cycle.snapshot.rules.currency) {
    return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(value ?? 0));
  }

  function savingSize(row: EqubParticipation) {
    const shares = row.savingPositions ?? (row.positions
      ? row.positions.split(",").map(positionNo => ({ positionNo: Number(positionNo.trim()), share: row.contributionFraction ?? 1 }))
      : []);
    if (!shares.length) return t("Unavailable");
    const full = shares.filter(position => Math.abs(position.share - 1) < 0.00001).length;
    const partial = shares.filter(position => Math.abs(position.share - 1) >= 0.00001);
    const parts = [
      full === 1 ? t("Full saving") : full === 2 ? t("Double saving")
        : full > 2 ? t("{count} full savings", { count: full }) : "",
      ...partial.map(position => t("{percent}% of one position", { percent: Math.round(position.share * 100) })),
    ].filter(Boolean);
    return parts.join(" + ") || t("Unavailable");
  }

  return <div aria-busy={pending}>
    {error && <Notice tone="error">{error} <Button variant="ghost" disabled={pending} onClick={() => void run(() => load())}>{t("Try again")}</Button></Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
    <SectionCard>
      {!roster ? !error && <LoadingState label={t("Loading member positions...")} /> : null}
      {roster && <>
        <nav className="ui-tabs equb-member-tabs" aria-label={t("Member lists")}>
          <button type="button" aria-current={memberTab === "current" ? "page" : undefined} onClick={() => setMemberTab("current")}>{t("Current EQUB")}</button>
          {roster.selectionWindowOpen && <button type="button" aria-current={memberTab === "next" ? "page" : undefined} onClick={() => setMemberTab("next")}>{t("Next EQUB registration")}{nextRoster?.totalItems ? ` (${nextRoster.totalItems})` : ""}</button>}
        </nav>
        {memberTab === "current" && <>
        {cycleFull && canAddMember && (
          <Notice tone="info">All {maxPositions} positions are taken. To add more members, increase “Max positions” in Setup.</Notice>
        )}
        <DirectoryToolbar
          action={canAddMember && (
            <Button disabled={pending || cycleFull || participantLimitReached} title={cycleFull ? t("This cycle is full — all {maxPositions} positions are taken.", { maxPositions }) : participantLimitReached ? t("This EQUB plan allows up to {maximumParticipants} participants in a cycle.", { maximumParticipants: readiness?.maximumParticipants ?? "" }) : undefined} onClick={() => { setDialogError(""); setModal(true); }}>{t("Add member")}</Button>
          )}
          search={search} onSearchChange={value => { setSearch(value); setPageNumber(1); }} searchPlaceholder="Search members, phone, or position" filters={[
          { id: "position-status", label: t("Member status"), value: statusFilter, onChange: value => { setStatusFilter(value); setPageNumber(1); }, options: [{ value: "ACTIVE", label: t("Active") }, { value: "INACTIVE", label: t("Inactive") }] },
          { id: "payout-status", label: t("Payout status"), value: payoutFilter, onChange: value => { setPayoutFilter(value); setPageNumber(1); }, options: [{ value: "NOT_SCHEDULED", label: t("Not scheduled") }, { value: "ORDER_ASSIGNED", label: t("Order assigned") }, { value: "AUTHORIZED", label: t("Authorized") }, { value: "PARTIALLY_PAID", label: t("Partially paid") }, { value: "PAID", label: t("Paid") }] },
        ]} onClearFilters={() => { setSearch(""); setStatusFilter("ALL"); setPayoutFilter("ALL"); setPageNumber(1); }} idPrefix="equb-participants" />
        {roster.items.length > 0 ? <DirectoryTable caption={t("Cycle member positions")} pagination={{ currentPage: pageNumber, totalPages: Math.max(1, Math.ceil(roster.totalItems / pageSize)), totalItems: roster.totalItems, pageSize, onPageChange: setPageNumber, onPageSizeChange: size => { setPageSize(size); setPageNumber(1); } }}>
          <thead>
            <tr>
              <th scope="col">{t("Full name")}</th>
              <th scope="col">{t("Positions")}</th>
              <th scope="col">{t("Phone")}</th>
              <th scope="col">{t("Role")}</th>
              <th scope="col">{t("Saving")}</th>
              <th scope="col">{t("Status")}</th>
              {roster.selectionWindowOpen && canEdit && <th scope="col">{t("Next EQUB registration")}</th>}
              <th scope="col">{t("Action")}</th>
            </tr>
          </thead>
          <tbody>
            {roster.items.map(row => (
              <tr
                key={row.cycleParticipationId}
                onClick={() => void openDetails(row)}
                style={{ cursor: "pointer" }}
              >
                <td>{row.personName ?? (actions.includes("PERSON_READ") ? t("Name unavailable") : t("Restricted"))}</td>
                <td>{positionsLabel(row)}</td>
                <td>{row.phone ?? (actions.includes("PERSON_READ") ? t("Not provided") : t("Restricted"))}</td>
                <td>{officerRolesOf(row).map(role => t(officerRoleLabels[role])).join(", ") || t("Member")}</td>
                <td>{savingLabel(row)}</td>
                <td><StatusBadge status={row.currentStatus} /></td>
                {roster.selectionWindowOpen && canEdit && (
                  <td onClick={e => e.stopPropagation()}>
                    {row.currentStatus === "ACTIVE" && (
                      <Button type="button" variant={row.continueNextCycle ? "secondary" : "ghost"} disabled={pending} onClick={() => setSelectionToConfirm({ row, add: !row.continueNextCycle })}>
                        {row.continueNextCycle ? t("Remove") : t("Add")}
                      </Button>
                    )}
                  </td>
                )}
                <td>
                  <div className="ui-actions" onClick={e => e.stopPropagation()}>
                    <Button type="button" variant="secondary" onClick={() => { setActivePosition(row); openEdit(row); }}>{t("Edit")}</Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DirectoryTable> : <EmptyState title={roster.totalItems ? t("No positions on this page") : (search || statusFilter !== "ALL" || payoutFilter !== "ALL" ? t("No matching members") : t("No members yet"))} action={(search || statusFilter !== "ALL" || payoutFilter !== "ALL") && <Button variant="secondary" onClick={() => { setSearch(""); setStatusFilter("ALL"); setPayoutFilter("ALL"); setPageNumber(1); }}>{t("Clear filters")}</Button>}>{roster.totalItems ? t("Choose another page.") : cycle.lifecycleStatus === "READY" ? t("Register a member and assign one or more positions in this cycle.") : t("No positions have been enrolled in this cycle.")}</EmptyState>}
        {roster.currentUserIsChairperson && (
          <div className="ui-actions" style={{ justifyContent: "flex-end", marginTop: "1rem" }}>
            <Button type="button" variant="secondary" disabled={pending} onClick={() => void openOwnershipTransfer()}>
              {t("Transfer ownership")}
            </Button>
          </div>
        )}
        </>}
        {memberTab === "next" && (!nextRoster ? <LoadingState label={t("Loading next EQUB registrations...")} /> : nextRoster.items.length ? <DirectoryTable caption={t("Members selected for next EQUB registration")} pagination={{ currentPage: nextPageNumber, totalPages: Math.max(1, Math.ceil(nextRoster.totalItems / nextRoster.pageSize)), totalItems: nextRoster.totalItems, pageSize: nextRoster.pageSize, onPageChange: setNextPageNumber, onPageSizeChange: size => { setNextPageSize(size); setNextPageNumber(1); } }}>
          <thead><tr><th scope="col">{t("Full name")}</th><th scope="col">{t("Phone")}</th></tr></thead>
          <tbody>{nextRoster.items.map(row => <tr key={row.cycleParticipationId}><td>{row.personName ?? (actions.includes("PERSON_READ") ? t("Name unavailable") : t("Restricted"))}</td><td>{row.phone ?? (actions.includes("PERSON_READ") ? t("Not provided") : t("Restricted"))}</td></tr>)}</tbody>
        </DirectoryTable> : <EmptyState title={t("No members selected for next EQUB registration")} />)}
      </>}
    </SectionCard>
    {selectionToConfirm && <ConfirmationDialog
      title={selectionToConfirm.add ? t("Add member to next EQUB registration?") : t("Remove member from next EQUB registration?")}
      description={selectionToConfirm.add ? t("This member will be added to the next EQUB registration list and notified.") : t("This member will be removed from the next EQUB registration list and notified.")}
      confirmLabel={selectionToConfirm.add ? t("Add member") : t("Remove member")}
      confirmVariant={selectionToConfirm.add ? "primary" : "danger"}
      busy={pending}
      onCancel={() => setSelectionToConfirm(undefined)}
      onConfirm={() => void setContinue(selectionToConfirm.row.cycleParticipationId, selectionToConfirm.add)}
    />}
    {modal && !resolved && <Dialog title={t("Add member")} busy={pending} onClose={close}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      {/* A member is one account, keyed on their number, so that is asked first. */}
      <form noValidate onSubmit={lookupPhone}>
        <Field required id="lookup-phone" label={t("Phone number")} error={errors["lookup-phone"]}>
          <Input placeholder="+251911223344" name="phone" type="tel" required minLength={5} maxLength={64} disabled={pending} autoFocus />
        </Field>
        <div className="ui-dialog-footer">
          <Button disabled={pending}>{pending ? t("Checking...") : t("Next")}</Button>
        </div>
      </form>
    </Dialog>}
    {modal && resolved && alreadyInCycle && <Dialog title={t("Already in this cycle")} busy={pending} onClose={close}>
      <Notice tone="info">
        {resolvedName} already holds {alreadyInCycle.enrolledLabel ?? t("a position")} in
        this cycle. To change how much they save, edit their saving instead.
      </Notice>
      <div className="ui-dialog-footer">
        <Button type="button" variant="secondary" onClick={() => { setResolved(undefined); setDialogError(""); }}>{t("Back")}</Button>
      </div>
    </Dialog>}
    {modal && resolved && !alreadyInCycle && <Dialog title={t("Add member")} busy={pending} onClose={close}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <form noValidate data-member-register onSubmit={registerMember}>
        {resolved.status === "IN_TENANT" && (
          <Notice tone="info">{resolvedName} is already in this organization — their details stay as they are.</Notice>
        )}
        {resolved.status === "ACCOUNT_ELSEWHERE" && (
          <Notice tone="info">{resolvedName} already has an account ({resolved.phone}). We'll link it, so they keep one profile across all organizations.</Notice>
        )}
        {resolved.status === "NEW" ? <>
          <Field required id="register-name" label={t("Full name")} error={errors["register-name"]}><Input placeholder="Dawit Bekele Tadesse" name="name" required minLength={2} maxLength={200} disabled={pending} autoFocus /></Field>
          <Field required id="register-phone" label={t("Phone number")} error={errors["register-phone"]}><Input name="phone" type="tel" required minLength={5} maxLength={64} defaultValue={resolved.phone} disabled={pending} /></Field>
          <Field id="register-alternate-phone" label={t("Additional phone number")} optional error={errors["register-alternate-phone"]}><Input name="alternatePhone" type="tel" maxLength={64} disabled={pending} /></Field>
          <div className="ui-form-grid">
            <Field id="register-identityType" label={t("Identifier type")} optional>
              <Select name="identityType" defaultValue="" disabled={pending}>
                <option value="">{t("None")}</option>
                {PlatformValidation.IdentifierTypeSchema.options.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </Select>
            </Field>
            <EvidenceUpload
              id="register-identityValue"
              tenantId={tenantId}
              label={t("ID photo")}
              hint={t("Upload a photo of the ID (JPEG, PNG or PDF).")}
              preview
              value={idPhoto}
              onChange={fileId => setIdPhoto(fileId)}
              disabled={pending}
            />
            <input type="hidden" name="identityValue" value={idPhoto ?? ""} />
          </div>
        </> : <input type="hidden" name="phone" value={resolved.phone} />}
        <Field id="register-email" label={t("Email address")} optional error={errors["register-email"]}>
          <Input name="email" type="email" maxLength={254} defaultValue={resolved.user?.email ?? ""} disabled={pending} />
        </Field>
        <Field id="register-role" label={t("Role")} hint={t("Tenant role assigned to this member")}><Select name="role" defaultValue="Member" disabled={pending}><option value="Member">{t("Member")}</option>{enabledOfficerRoles.includes("COLLECTOR") && <option value="Collector">{t("Collector")}</option>}{enabledOfficerRoles.includes("SECRETARY") && <option value="Secretary">{t("Secretary")}</option>}{enabledOfficerRoles.includes("CHAIRPERSON") && <option value="Chairperson">{t("Chairperson")}</option>}</Select></Field>
        <Field required id="register-saving" label={t("Saving amount")} hint={t("One full saving takes one position.")}>
          <Select name="saving" value={savingChoiceOf(positionCount, hasCoMember)} onChange={e => chooseSaving(e.target.value)} disabled={pending}>
            {savingOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>
        {!hasCoMember && savingChoice === "custom" && (
          <Field id="register-saving-count" label={t("How many full savings")}>
            <Input
              type="number" min={1} max={20} value={String(positionCount)} disabled={pending}
              onChange={e => setPositionCount(Math.max(1, Number(e.target.value) || 1))}
            />
          </Field>
        )}
        {hasCoMember && (
          <div style={{ margin: "1rem 0", padding: "0.75rem", background: "var(--ui-surface-muted, #f9fafb)", borderRadius: "0.5rem" }}>
            <Field id="register-holder-share" label={t("This member's share")} hint={t("A full saving is 1.00.")}>
              <Input
                type="number" min={0.0001} max={1} step={0.0001} value={holderShare} disabled={pending}
                onChange={e => setHolderShare(e.target.value)}
              />
            </Field>
            {shareHolders.length > 0 && <div style={{ marginBottom: "0.5rem" }}>
              {shareHolders.map((co, i) => <div key={`${co.personName}-${i}`} style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.4rem 0", borderBottom: "1px solid var(--ui-border, #e5e7eb)" }}>
                {/* minWidth 0 keeps the name on one line instead of one letter per row. */}
                <span style={{ flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {co.personName}
                </span>
                <Input
                  type="number" min={0.0001} max={1} step={0.0001} value={String(co.fraction)}
                  disabled={pending} style={{ flex: "0 0 5.5rem", width: "5.5rem" }}
                  onChange={e => setShareHolders(prev => prev.map((c, j) => j === i ? { ...c, fraction: Number(e.target.value) } : c))}
                />
                <Button type="button" variant="ghost" disabled={pending} style={{ flex: "0 0 auto" }}
                  onClick={() => setShareHolders(prev => prev.filter((_, j) => j !== i))}>{t("Remove")}</Button>
              </div>)}
            </div>}
            {coPickerOpen ? <div style={{ padding: "0.75rem", background: "var(--ui-surface, #fff)", borderRadius: "0.4rem", border: "1px solid var(--ui-border, #e5e7eb)" }}>
              <Field id="enroll-share-holder-name" label={t("Share holder name")}>
                <Input value={pendingCoName} maxLength={200} disabled={pending} autoFocus
                  onChange={e => setPendingCoName(e.target.value)} />
              </Field>
              <Field id="enroll-share-holder-share" label={t("Their share")}
                hint={`${fromParts(leftParts)} of this position is free.`}>
                <Input
                  type="number" min={0.0001} max={1} step={0.0001} value={pendingCoShare} disabled={pending}
                  onChange={e => setPendingCoShare(e.target.value)}
                />
              </Field>
              <div className="ui-actions">
                <Button type="button" variant="secondary" disabled={pending || pendingCoName.trim().length < 2}
                  onClick={() => {
                    setShareHolders(prev => [...prev, { personName: pendingCoName.trim(), fraction: Number(pendingCoShare) }]);
                    setCoPickerOpen(false); setPendingCoName(""); setPendingCoShare("");
                  }}>{t("Add")}</Button>
                <Button type="button" variant="ghost" disabled={pending} onClick={() => { setCoPickerOpen(false); setPendingCoName(""); setPendingCoShare(""); }}>{t("Cancel")}</Button>
              </div>
            </div> : leftParts > 0 && (
              <Button type="button" variant="ghost" disabled={pending} onClick={() => { setPendingCoShare(fromParts(leftParts)); setCoPickerOpen(true); }}>+ Add share holder</Button>
            )}
            <p className="ui-help" style={{ margin: "0.5rem 0 0 0", color: sharesComplete ? undefined : "var(--ui-error, #b91c1c)" }}>
              {sharesComplete
                ? t("Shares add up to one full saving.")
                : leftParts > 0
                  ? `${fromParts(leftParts)} of this position is still unassigned.`
                  : t("The shares add up to {leftParts}; they must add up to 1.0000.", { leftParts: fromParts(SHARE_PARTS - leftParts) })}
            </p>
          </div>
        )}
        {/* A shared position is still one position and still needs its number,
            so this stays whichever way the saving is made. */}
        {(() => {
          const held = positionHolders();
          // Never offer more than the cycle's max positions; only fall back to held+new when no max is set.
          const capacity = cycle.snapshot.rules.memberCapacity ?? (held.size + positionCount);
          const slots = Array.from({ length: capacity }, (_, i) => i + 1);
          const full = pickedPositions.length >= positionCount;
          return <Field
            required
            id="register-positions"
            label={positionCount === 1 ? t("Position") : `Positions (choose ${positionCount})`}
            error={errors["register-positions"]}
            hint={full
              ? positionCount === 1 ? t("Position chosen.") : `All ${positionCount} positions chosen.`
              : `Choose ${positionCount - pickedPositions.length} more.`}
          >
            <div style={{
              display: "flex", gap: "0.35rem", overflowX: "auto", padding: "0.25rem 0",
              scrollbarWidth: "thin",
            }}>
              {slots.map(no => {
                const holder = held.get(no);
                const chosen = pickedPositions.includes(no);
                // A slot someone else holds is not on offer; once the saving is
                // covered the rest close until a choice is given back.
                const disabled = pending || !!holder || (!chosen && full);
                return <label
                  key={no}
                  title={holder ? t("Held by {name}", { name: holder.name }) : chosen ? t("Chosen") : t("Free")}
                  style={{
                    flex: "0 0 auto", display: "flex", flexDirection: "column", alignItems: "center",
                    gap: "0.15rem", minWidth: "2.6rem", padding: "0.3rem 0.1rem",
                    border: `1px solid ${chosen ? "var(--ui-primary, #0f766e)" : "var(--ui-border, #e5e7eb)"}`,
                    borderRadius: "0.35rem",
                    background: chosen ? "var(--ui-primary, #0f766e)" : holder ? "var(--ui-surface-muted, #f9fafb)" : "transparent",
                    color: chosen ? "var(--ui-on-primary, #fff)" : holder ? "var(--ui-muted, #6b7280)" : undefined,
                    cursor: disabled ? "not-allowed" : "pointer",
                    opacity: holder ? 0.65 : 1,
                  }}
                >
                  <input
                    type="checkbox" checked={chosen} disabled={disabled}
                    style={{ margin: 0 }}
                    onChange={() => setPickedPositions(prev => prev.includes(no)
                      ? prev.filter(n => n !== no)
                      : [...prev, no])}
                  />
                  <span style={{ fontSize: "0.8rem" }}>{no}</span>
                </label>;
              })}
            </div>
          </Field>;
        })()}
        <div className="ui-dialog-footer"><Button type="button" variant="secondary" disabled={pending} onClick={() => { setResolved(undefined); setDialogError(""); }}>{t("Back")}</Button><Button disabled={pending || (hasCoMember && !sharesComplete)}>{pending ? t("Adding...") : resolved.status === "NEW" ? t("Register member") : alreadyInCycle ? t("Add another position") : t("Add to this cycle")}</Button></div>
      </form>
    </Dialog>}
    {dialogMode === "details" && activePosition && <Dialog title={activePosition.personName ?? t("Member details")} placement="right" onClose={closePositionDialog}>
      <dl className="ui-config-grid">
        <div><dt>{t("Full name")}</dt><dd>{activePosition.personName ?? (actions.includes("PERSON_READ") ? t("Name unavailable") : t("Restricted"))}</dd></div>
        <div><dt>{t("Phone")}</dt><dd>{activePosition.phone ?? (actions.includes("PERSON_READ") ? t("Not provided") : t("Restricted"))}</dd></div>
        {activePosition.alternatePhone && (
          <div><dt>{t("Additional phone")}</dt><dd>{activePosition.alternatePhone}</dd></div>
        )}
        {(activePosition.identityType || activePosition.identityValue) && <>
          <div><dt>{t("ID type")}</dt><dd>{activePosition.identityType ? t(activePosition.identityType) : t("Not provided")}</dd></div>
          <div><dt>{t("ID document")}</dt><dd>{activePosition.identityValue
            ? <a href={`/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(activePosition.identityValue)}`} target="_blank" rel="noreferrer noopener">{t("Open")}</a>
            : t("Not provided")}</dd></div>
        </>}
        <div><dt>{t("Role")}</dt><dd>{officerRolesOf(activePosition).map(role => t(officerRoleLabels[role])).join(", ") || t("Member")}</dd></div>
        <div><dt>{t("Assigned positions")}</dt><dd>{activePosition.positions ?? activePosition.participationNo}</dd></div>
        <div><dt>{t("Saving size")}</dt><dd>{savingSize(activePosition)}</dd></div>
        {activePosition.shareHolders && activePosition.shareHolders.length > 0 && (
          <div style={{ gridColumn: "1 / -1" }}><dt>{t("Share holders")}</dt><dd>
            {activePosition.shareHolders.map(co => (
              <div key={co.shareHolderId}>{co.personName ?? t("Share holder")}  -  {formatShare(Number(co.contributionFraction))}</div>
            ))}
          </dd></div>
        )}
        <div><dt>{t("Enrollment date")}</dt><dd>{activePosition.joinedAt ? formatDate(activePosition.joinedAt, t.locale) : t("Unavailable")}</dd></div>
        <div><dt>{t("Member status")}</dt><dd><StatusBadge status={activePosition.currentStatus} /></dd></div>
        <div><dt>{t("Assigned turn")}</dt><dd>{activePosition.turnNo ? t("Round {number}", { number: activePosition.turnNo }) : t("Not assigned")}</dd></div>
        <div><dt>{t("Total paid")}</dt><dd>{activePosition.totalPaid !== undefined ? amount(activePosition.totalPaid, activePosition.currency) : detailsLoading ? t("Loading...") : "—"}</dd></div>
        <div><dt>{t("Total remaining")}</dt><dd>{activePosition.totalRemaining !== undefined ? amount(activePosition.totalRemaining, activePosition.currency) : detailsLoading ? t("Loading...") : "—"}</dd></div>
        <div><dt>{t("Rounds paid")}</dt><dd>{activePosition.paidRounds !== undefined && activePosition.totalRounds !== undefined ? t("{paid} of {total}", { paid: activePosition.paidRounds, total: activePosition.totalRounds }) : detailsLoading ? t("Loading...") : "—"}</dd></div>
        <div><dt>{t("Winner / payout")}</dt><dd>
          {activePosition.winningPayouts?.length ? activePosition.winningPayouts.map(win => (
            <div key={win.roundNo}>{t("Round {number}", { number: win.roundNo })} · <StatusBadge status={win.status} /></div>
          )) : detailsLoading ? t("Loading...")
            : activePosition.totalRounds && (activePosition.drawnRounds ?? 0) >= activePosition.totalRounds
              ? t("No win recorded") : t("Not drawn yet")}
        </dd></div>
      </dl>

      <div className="ui-dialog-footer">
        <Button type="button" variant="primary" onClick={() => { openEdit(activePosition); }}>{t("Edit")}</Button>
      </div>
    </Dialog>}
    {dialogMode === "edit" && activePosition && <Dialog title={activePosition.personName ?? t("Edit member")} placement="right" busy={pending} onClose={closePositionDialog}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <form noValidate onSubmit={saveProfile}>
        <Field required id="edit-participant-name" label={t("Full name")} error={errors["name"]}>
          <Input name="name" defaultValue={activePosition.personName ?? ""} required disabled={pending} autoFocus />
        </Field>
        <Field required id="edit-participant-phone" label={t("Phone number")} error={errors["phone"]}>
          <Input placeholder="+251911223344" name="phone" type="tel" required minLength={5} maxLength={64} defaultValue={activePosition.phone ?? ""} disabled={pending} />
        </Field>
        <Field id="edit-participant-alternate-phone" label={t("Additional phone number")} optional error={errors["alternatePhone"]}>
          <Input name="alternatePhone" type="tel" maxLength={64} defaultValue={activePosition.alternatePhone ?? ""} disabled={pending} />
        </Field>
        <Field id="edit-participant-email" label={t("Email address")} optional error={errors["email"]}>
          <Input name="email" type="email" maxLength={254} defaultValue={activePosition.email ?? ""} disabled={pending} />
        </Field>
        <Field id="edit-participant-roles" label={t("Officer roles")} hint={activePosition.roleEditable === false ? t("Your own role is read-only.") : undefined}>
          <div style={{ display: "grid", gap: "0.35rem" }}>
            {editableOfficerRoles.map(role => (
              <label key={role} style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <input
                  type="checkbox"
                  name="roles"
                  value={role}
                  defaultChecked={officerRolesOf(activePosition).includes(role)}
                  disabled={pending || activePosition.roleEditable === false}
                />
                <span>{t(officerRoleLabels[role])}</span>
              </label>
            ))}
          </div>
        </Field>
        <div className="ui-form-grid">
          <Field id="edit-identityType" label={t("Identifier type")} optional>
            <Select name="identityType" defaultValue={activePosition.identityType ?? ""} disabled={pending}>
              <option value="">{t("None")}</option>
              {PlatformValidation.IdentifierTypeSchema.options.map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </Select>
          </Field>
          <EvidenceUpload
            id="edit-identityValue"
            tenantId={tenantId}
            label={t("ID photo")}
            hint={t("Upload a photo of the ID (JPEG, PNG or PDF).")}
            preview
            value={idPhoto}
            onChange={fileId => setIdPhoto(fileId)}
            disabled={pending}
          />
          <input type="hidden" name="identityValue" value={idPhoto ?? ""} />
        </div>
        <Field required id="edit-saving" label={t("Saving amount")} hint={t("One full saving takes one position.")}>
          <Select
            name="saving"
            value={savingChoiceOf(positionCount, editHasCoMember)}
            onChange={e => chooseSaving(e.target.value, true)}
            disabled={pending || !canEdit}
          >
            {savingOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>
        {!editHasCoMember && savingChoice === "custom" && (
          <Field id="edit-saving-count" label={t("How many full savings")}>
            <Input
              type="number" min={1} max={20} value={String(positionCount)} disabled={pending || !canEdit}
              onChange={e => setPositionCount(Math.max(1, Number(e.target.value) || 1))}
            />
          </Field>
        )}
        {(() => {
          const held = positionHolders();
          const mine = ownPositions(activePosition);
          // Offer the same position set as the add form: up to the cycle's max positions.
          const capacity = cycle.snapshot.rules.memberCapacity ?? Math.max(held.size, ...mine);
          const slots = Array.from({ length: capacity }, (_, i) => i + 1);
          const full = pickedPositions.length >= positionCount;
          return <Field
            id="edit-position"
            label={mine.length > 1 ? t("Positions") : t("Position")}
            hint={t("Choosing a position another member holds swaps the two.")}
          >
            <div style={{
              display: "flex", gap: "0.35rem", overflowX: "auto", padding: "0.25rem 0",
              scrollbarWidth: "thin",
            }}>
              {slots.map(no => {
                const holder = held.get(no);
                const chosen = pickedPositions.includes(no);
                // Positions this member already holds stay selectable; a slot someone
                // else holds is off limits, and once the count is met the rest close.
                const otherHolder = holder && !mine.includes(no);
                const disabled = pending || !canEdit || !!otherHolder || (!chosen && full);
                return <label
                  key={no}
                  title={otherHolder ? t("Held by {name}", { name: holder.name }) : chosen ? t("Chosen") : t("Free")}
                  style={{
                    flex: "0 0 auto", display: "flex", flexDirection: "column", alignItems: "center",
                    gap: "0.15rem", minWidth: "2.6rem", padding: "0.3rem 0.1rem",
                    border: `1px solid ${chosen ? "var(--ui-primary, #0f766e)" : "var(--ui-border, #e5e7eb)"}`,
                    borderRadius: "0.35rem",
                    background: chosen ? "var(--ui-primary, #0f766e)" : otherHolder ? "var(--ui-surface-muted, #f9fafb)" : "transparent",
                    color: chosen ? "var(--ui-on-primary, #fff)" : otherHolder ? "var(--ui-muted, #6b7280)" : undefined,
                    cursor: disabled ? "not-allowed" : "pointer",
                    opacity: otherHolder ? 0.65 : 1,
                  }}
                >
                  <input
                    type="checkbox" checked={chosen} disabled={disabled}
                    style={{ margin: 0 }}
                    onChange={() => setPickedPositions(prev => prev.includes(no)
                      ? prev.filter(n => n !== no)
                      : [...prev, no])}
                  />
                  <span style={{ fontSize: "0.8rem" }}>{no}</span>
                </label>;
              })}
            </div>
          </Field>;
        })()}
        {editHasCoMember && (() => {
          // Shares are decimals of one full saving, counted exactly.
          const leftHere = remainingParts(holderShare, editCoMembers);
          const free = leftHere / SHARE_PARTS;
          const complete = leftHere === 0;
          return <div style={{ margin: "1rem 0", padding: "0.75rem", background: "var(--ui-surface-muted, #f9fafb)", borderRadius: "0.5rem" }}>
            <Field id="edit-holder-share" label={t("This member's share")} hint={t("A full saving is 1.00.")}>
              <Input
                name="savingAmount" type="number" min={0.0001} max={1} step={0.0001}
                value={holderShare} disabled={pending || !canEdit}
                onChange={e => setHolderShare(e.target.value)}
              />
            </Field>

            {editCoMembers.length > 0 && <div style={{ marginBottom: "0.5rem" }}>
              {editCoMembers.map((co, index) => (
                <div key={`${co.personName}-${index}`} style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.4rem 0", borderBottom: "1px solid var(--ui-border, #e5e7eb)" }}>
                  {/* minWidth 0 stops the name being squeezed to one letter per line
                      by the share box and the button beside it. */}
                  <span style={{ flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {co.personName}
                  </span>
                  <Input
                    type="number" min={0.0001} max={1} step={0.0001} value={String(co.fraction)}
                    disabled={pending || !canEdit}
                    style={{ flex: "0 0 5.5rem", width: "5.5rem" }}
                    onChange={e => setEditCoMembers(prev => prev.map((row, i) =>
                      i === index ? { ...row, fraction: Number(e.target.value) } : row))}
                  />
                  {canEdit && (
                    <Button type="button" variant="ghost" disabled={pending}
                      style={{ flex: "0 0 auto" }}
                      onClick={() => setEditCoMembers(prev => prev.filter((_, i) => i !== index))}>{t("Remove")}</Button>
                  )}
                </div>
              ))}
            </div>}

            {canEdit && (coPickerOpen ? <div style={{ marginTop: "0.5rem", padding: "0.75rem", background: "var(--ui-surface, #fff)", borderRadius: "0.4rem", border: "1px solid var(--ui-border, #e5e7eb)" }}>
              <Field id="share-holder-name" label={t("Share holder name")}>
                <Input value={pendingCoName} maxLength={200} disabled={pending} autoFocus
                  onChange={e => setPendingCoName(e.target.value)} />
              </Field>
              <Field id="share-holder-share" label={t("Their share")} hint={`${free.toFixed(2)} of this position is free.`}>
                <Input
                  type="number" min={0.0001} max={1} step={0.0001} value={pendingCoShare} disabled={pending}
                  onChange={e => setPendingCoShare(e.target.value)} />
              </Field>
              <div className="ui-actions">
                <Button type="button" variant="secondary"
                  disabled={pending || pendingCoName.trim().length < 2 || !(Number(pendingCoShare) > 0)}
                  onClick={() => {
                    setEditCoMembers(prev => [...prev, { personName: pendingCoName.trim(), fraction: Number(pendingCoShare) }]);
                    setCoPickerOpen(false); setPendingCoName(""); setPendingCoShare("");
                  }}>{t("Add")}</Button>
                <Button type="button" variant="ghost" disabled={pending}
                  onClick={() => { setCoPickerOpen(false); setPendingCoName(""); setPendingCoShare(""); }}>{t("Cancel")}</Button>
              </div>
            </div> : (
              <Button type="button" variant="ghost" disabled={pending}
                onClick={() => {
                  setPendingCoShare(free > 0 ? free.toFixed(2) : "");
                  setCoPickerOpen(true);
                }}>+ Add share holder</Button>
            ))}

            {/* Nothing is sent until the shares make exactly one full saving. */}
            <p className="ui-help" style={{ margin: "0.5rem 0 0 0", color: complete ? undefined : "var(--ui-error, #b91c1c)" }}>
              {complete
                ? t("Shares add up to one full saving.")
                : free > 0
                  ? `${free.toFixed(2)} of this position is still unassigned.`
                  : t("The shares add up to {free}; they must add up to 1.00.", { free: (1 - free).toFixed(2) })}
            </p>
          </div>;
        })()}
        {/* Left of, and above, Save: reachable but never the easy misclick.
            Deactivating is destructive, so only that way round is coloured. */}
        {((canEdit && activePosition.currentStatus === "ACTIVE") || (canEnroll && activePosition.currentStatus === "INACTIVE")) && (() => {
          const isActive = activePosition.currentStatus === "ACTIVE";
          return <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap", marginTop: "1.25rem" }}>
            <Button
              type="button" variant="ghost" disabled={pending}
              style={isActive ? { color: "var(--ui-error, #b91c1c)" } : undefined}
              onClick={() => isActive ? setDialogMode("deactivate") : void reactivate()}
            >
              {isActive ? t("Deactivate member") : t("Activate member")}
            </Button>
            {canEdit && isActive && activePosition.removable && (
              <Button type="button" variant="ghost" disabled={pending} style={{ color: "var(--ui-error, #b91c1c)" }} onClick={() => void removeMember()}>
                {t("Remove from EQUB")}
              </Button>
            )}
          </div>;
        })()}
        {activePosition.carriedOver && <p className="ui-help" style={{ marginTop: "0.5rem" }}>Carried over from the previous cycle.</p>}
        <div className="ui-dialog-footer">
          <Button disabled={pending || !editSharesComplete}>{pending ? t("Saving...") : t("Save changes")}</Button>
        </div>
      </form>
    </Dialog>}
    {dialogMode === "deactivate" && activePosition && <Dialog title={t("Member leaving?")} busy={pending} onClose={closePositionDialog}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <dl className="ui-config-grid">
        <div><dt>{t("Member")}</dt><dd>{activePosition.personName ?? t("Member")}</dd></div>
        <div><dt>{t("Positions")}</dt><dd>{activePosition.positions ?? activePosition.participationNo}</dd></div>
      </dl>
      <p>{t("Choose what happens next.")}</p>
      <div className="ui-dialog-footer" style={{ justifyContent: "space-between" }}>
        <Button type="button" variant="secondary" disabled={pending} onClick={closePositionDialog}>{t("Keep member active")}</Button>
        <Button type="button" variant="danger" disabled={pending} onClick={() => void deactivate()}>{pending ? t("Saving...") : t("Stop and return savings")}</Button>
      </div>
    </Dialog>}
    {ownershipTransferOpen && <Dialog title={t("Transfer ownership")} busy={pending} onClose={closeOwnershipTransfer}>
      {dialogError && <Notice tone="error">{dialogError}</Notice>}
      <Notice tone="info">{t("Verify your current password. The new Chairperson will be notified by SMS.")}</Notice>
      {pending && !transferCandidates.length ? (
        <LoadingState label={t("Loading active members...")} />
      ) : transferCandidates.length ? (
        <form noValidate onSubmit={transferOwnership}>
          <Field required id="transfer-chairperson" label={t("New Chairperson")}>
            <Select
              required
              value={transferParticipationId}
              onChange={event => setTransferParticipationId(event.target.value)}
              disabled={pending}
            >
              <option value="">{t("Select a member")}</option>
              {transferCandidates.map(member => (
                <option key={member.cycleParticipationId} value={member.cycleParticipationId}>
                  {member.personName ?? t("Member")} {member.phone ? `· ${member.phone}` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field required id="transfer-password" label={t("Current password")}>
            <Input
              type="password"
              required
              autoComplete="current-password"
              value={transferPassword}
              onChange={event => setTransferPassword(event.target.value)}
              disabled={pending}
            />
          </Field>
          <div className="ui-dialog-footer">
            <Button type="button" variant="secondary" disabled={pending} onClick={closeOwnershipTransfer}>{t("Cancel")}</Button>
            <Button disabled={pending || !transferParticipationId || !transferPassword}>
              {pending ? t("Transferring...") : t("Transfer ownership")}
            </Button>
          </div>
        </form>
      ) : (
        <>
          {!pending && !dialogError && <Notice tone="info">{t("No other active members are available to become Chairperson.")}</Notice>}
          <div className="ui-dialog-footer">
            <Button type="button" variant="secondary" disabled={pending} onClick={closeOwnershipTransfer}>{t("Close")}</Button>
          </div>
        </>
      )}
    </Dialog>}
  </div>;
}
