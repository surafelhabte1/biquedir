"use client"; import { useT } from "../../i18n/client";

import { useState, type FormEvent } from "react";
import type { EdirMemberFamilyPage as FamilyPageData } from "../../../../../packages/contracts/src/platform/member-portal.ts";
import { Button, DataTable, DirectoryToolbar, EmptyState, Field, Input, Notice, Pagination, Select, StatusBadge } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";
import { addisCalendarDate } from "../../i18n/ethiopian.ts";

type RequestDraft = { key: string; name: string; relationshipType: string; effectiveFrom: string; phone: string; noPhone: boolean; error: string; phoneError: string };
const PHONE_PATTERN = /^(?:(?:09|07)\d{8}|\+251[79]\d{8})$/;
const today = () => addisCalendarDate();
function newRequestDraft(): RequestDraft {
  return { key: crypto.randomUUID(), name: "", relationshipType: "SPOUSE", effectiveFrom: today(), phone: "", noPhone: false, error: "", phoneError: "" };
}

const relationshipTypes = [
  ["SPOUSE", "Spouse"],
  ["CHILD", "Child"],
  ["FATHER", "Father"],
  ["MOTHER", "Mother"],
] as const;
const householdRelationshipLabel = "Head of the household";

export function MemberFamilyPage({ tenantId, initialData }: { tenantId: string; initialData: FamilyPageData }) { const t = useT();
  const [data, setData] = useState(initialData);
  const [membershipId, setMembershipId] = useState(initialData.memberships[0]?.membershipId ?? "");
  const [drafts, setDrafts] = useState<RequestDraft[]>([newRequestDraft()]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const familyRows = data.memberships.flatMap((membership) => [
    {
      relationshipId: `household-${membership.membershipId}`,
      name: membership.currentHeadName || data.personName || data.memberName,
      relationshipType: "HEAD_OF_HOUSEHOLD",
      effectiveFrom: membership.currentHeadEffectiveFrom || membership.registeredAt,
      phone: membership.householdPhone ?? null,
      status: membership.headLifeStatus,
      workspaceName: membership.workspaceName,
      memberNumber: membership.memberNumber,
      customSupportTypes: membership.customSupportTypes ?? [],
    },
    ...membership.formerHouseholdHeads.map((formerHead) => ({
      relationshipId: `former-household-${formerHead.successionId}`,
      name: formerHead.name,
      relationshipType: "FORMER_HEAD_OF_HOUSEHOLD",
      effectiveFrom: membership.registeredAt,
      effectiveTo: formerHead.effectiveTo,
      phone: formerHead.phone ?? null,
      status: "DECEASED",
      lifeStatus: "DECEASED" as const,
      workspaceName: membership.workspaceName,
      memberNumber: membership.memberNumber,
      customSupportTypes: membership.customSupportTypes ?? [],
    })),
    ...membership.familyMembers.map((familyMember) => ({
      ...familyMember,
      status: familyMember.lifeStatus,
      workspaceName: membership.workspaceName,
      memberNumber: membership.memberNumber,
      customSupportTypes: membership.customSupportTypes ?? [],
    })),
    ...membership.requests.map((request) => ({
      relationshipId: request.requestId,
      name: request.relatedPersonName,
      relationshipType: request.relationshipType,
      effectiveFrom: request.effectiveFrom,
      phone: null as string | null,
      status: request.status,
      workspaceName: membership.workspaceName,
      memberNumber: membership.memberNumber,
      customSupportTypes: membership.customSupportTypes ?? [],
    })),
  ]);
  const selectedMembership = data.memberships.find((membership) => membership.membershipId === membershipId);
  const customSupportTypes = selectedMembership?.customSupportTypes ?? [];
  function relationshipLabel(value: string, customTypes: { id: string; name: string }[] = customSupportTypes) {
    if (value === "HEAD_OF_HOUSEHOLD") return householdRelationshipLabel;
    if (value === "FORMER_HEAD_OF_HOUSEHOLD") return t("Former head");
    if (value.startsWith("CUSTOM_SUPPORT:")) {
      return customTypes.find((item) => item.id === value.slice("CUSTOM_SUPPORT:".length))?.name ?? t("Custom relationship");
    }
    return t(relationshipTypes.find(([type]) => type === value)?.[1] ?? value);
  }
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const matchingFamilyRows = familyRows.filter((row) =>
    !normalizedSearch
    || row.name.toLocaleLowerCase().includes(normalizedSearch)
    || row.workspaceName.toLocaleLowerCase().includes(normalizedSearch)
    || row.memberNumber.toLocaleLowerCase().includes(normalizedSearch)
    || relationshipLabel(row.relationshipType, row.customSupportTypes).toLocaleLowerCase().includes(normalizedSearch),
  );
  const totalPages = Math.max(1, Math.ceil(matchingFamilyRows.length / pageSize));
  const visibleFamilyRows = matchingFamilyRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function updateDraft(key: string, update: Partial<RequestDraft>) {
    setDrafts((current) => current.map((draft) => draft.key === key ? { ...draft, ...update } : draft));
  }

  async function refresh() {
    const response = await fetch(`/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/family`, { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error("Unable to refresh your family information.");
    const next = await response.json() as FamilyPageData;
    setData(next);
    if (!next.memberships.some((membership) => membership.membershipId === membershipId)) {
      setMembershipId(next.memberships[0]?.membershipId ?? "");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const phoneProblem = (draft: RequestDraft) => draft.noPhone ? "" : !draft.phone.trim()
      ? t("Enter the family member's phone number or choose No phone.")
      : !PHONE_PATTERN.test(draft.phone.trim()) ? t("Use 09 or 07 followed by 8 digits, or +2519 or +2517 followed by 8 digits.") : "";
    const invalid = drafts.some((draft) => draft.name.trim().length < 2 || !draft.effectiveFrom || phoneProblem(draft));
    if (invalid) {
      setDrafts((current) => current.map((draft) => ({
        ...draft,
        error: draft.name.trim().length < 2 ? t("Enter at least 2 characters for the name.") : !draft.effectiveFrom ? t("Choose an effective date.") : "",
        phoneError: phoneProblem(draft),
      })));
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch(`/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/family`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          membershipId,
          requests: drafts.map(({ name, relationshipType, effectiveFrom, phone, noPhone }) => ({ relatedPersonName: name.trim(), relationshipType, effectiveFrom, ...(noPhone ? { noPhone: true } : { phone: phone.trim() }) })),
        }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(payload?.message ? t(payload.message) : t("Your family request could not be submitted."));
      }
      const submittedCount = drafts.length;
      setDrafts([newRequestDraft()]);
      setDialogOpen(false);
      setSuccess(t(submittedCount === 1 ? "{count} family request sent to your EDIR administrator for review." : "{count} family requests sent to your EDIR administrator for review.", { count: submittedCount }));
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Your family request could not be submitted."));
    } finally {
      setBusy(false);
    }
  }

  // A former head's account sees the household's history; the current head makes requests.
  const viewOnlyHouseholds = data.memberships.filter((membership) => membership.viewOnly);
  const canRequest = data.memberships.some((membership) => !membership.viewOnly);
  return <div className="ui-workflow member-family-page">
    {viewOnlyHouseholds.map((membership) => <Notice key={membership.membershipId}>{t("{name} now heads this household. This account can view the household's records but cannot make requests.", { name: membership.currentHeadName || t("The successor") })}</Notice>)}
    {error && <Notice tone="error">{error}</Notice>}
    {success && <Notice tone="success" onDismiss={() => setSuccess("")}>{success}</Notice>}
    {data.memberships.length ? <>
      <section className="ui-card edir-members-register member-family-register">
        <div className="platform-management-toolbar member-family-toolbar">
          <DirectoryToolbar
            idPrefix="member-family-directory"
            search={search}
            onSearchChange={(value) => { setSearch(value); setCurrentPage(1); }}
            searchPlaceholder="Search family members"
            action={canRequest ? <Button type="button" onClick={() => { setError(""); setMembershipId(data.memberships.find((membership) => !membership.viewOnly)?.membershipId ?? membershipId); setDialogOpen(true); }}>{t("Add family member")}</Button> : undefined}
          />
        </div>
      {visibleFamilyRows.length ? <DataTable caption={t("Family members and pending requests")}>
        <thead><tr><th>EDIR</th><th>{t("Family member")}</th><th>{t("Relationship")}</th><th>{t("Phone number")}</th><th>{t("Effective from")}</th><th>{t("Status")}</th></tr></thead>
        <tbody>{visibleFamilyRows.map((row) => <tr key={row.relationshipId}>
          <td>{row.workspaceName}<small className="member-family-index">Index {row.memberNumber}</small></td>
          <td>{row.name}</td>
          <td>{relationshipLabel(row.relationshipType, row.customSupportTypes)}</td>
          <td>{row.phone || "-"}</td>
          <td>{formatDate(row.effectiveFrom, t.locale)}</td>
          <td><StatusBadge status={row.status} /></td>
        </tr>)}</tbody>
      </DataTable> : <EmptyState title={familyRows.length ? t("No matching family members") : t("No family members recorded")}>
        {familyRows.length ? t("Try another name, EDIR, or relationship.") : t("Use Add family member to submit a request to your EDIR administrator.")}
      </EmptyState>}
      {matchingFamilyRows.length > 0 && <Pagination currentPage={currentPage} totalPages={totalPages} totalItems={matchingFamilyRows.length} pageSize={pageSize} pageSizeOptions={[5, 10, 20, 50]} onPageChange={setCurrentPage} onPageSizeChange={(size) => { setPageSize(size); setCurrentPage(1); }} />}
      </section>

      {dialogOpen && <Dialog title={t("Request family members")} description={t("Submit one or more requests to your EDIR administrator. Approved relationships are added to your family register.")} size="wide" busy={busy} onClose={() => setDialogOpen(false)}>
        <form className="member-family-request-form" noValidate onSubmit={(event) => void submit(event)}>
          {data.memberships.length > 1 && <Field id="member-family-membership" label={t("EDIR membership")} required>
            <Select value={membershipId} onChange={(event) => {
              const nextId = event.target.value;
              const nextCustomTypes = data.memberships.find((membership) => membership.membershipId === nextId)?.customSupportTypes ?? [];
              setMembershipId(nextId);
              setDrafts((current) => current.map((draft) => draft.relationshipType.startsWith("CUSTOM_SUPPORT:") && !nextCustomTypes.some((item) => `CUSTOM_SUPPORT:${item.id}` === draft.relationshipType) ? { ...draft, relationshipType: "SPOUSE" } : draft));
            }} disabled={busy}>
              {data.memberships.map((membership) => <option key={membership.membershipId} value={membership.membershipId}>{membership.workspaceName}  -  Index {membership.memberNumber}</option>)}
            </Select>
          </Field>}
          <div className="member-family-request-rows">
            {drafts.map((draft, index) => <div className="member-family-request-row" key={draft.key}>
              <Field id={`member-family-name-${draft.key}`} className="member-family-cell-name" label={t("Family member name")} required error={draft.error}>
                <Input value={draft.name} onChange={(event) => updateDraft(draft.key, { name: event.target.value, error: "" })} minLength={2} maxLength={300} required disabled={busy} />
              </Field>
              <div className="member-family-phone">
              <Field id={`member-family-phone-${draft.key}`} label={t("Phone number")} required={!draft.noPhone} error={draft.phoneError}>
                <Input type="tel" inputMode="tel" autoComplete="off" placeholder={t("09, 07 or +251")} value={draft.noPhone ? "" : draft.phone} onChange={(event) => updateDraft(draft.key, { phone: event.target.value, phoneError: "" })} disabled={busy || draft.noPhone} />
              </Field>
              <label className="family-no-phone member-family-no-phone">
                <input type="checkbox" checked={draft.noPhone} onChange={(event) => updateDraft(draft.key, { noPhone: event.target.checked, phoneError: "" })} disabled={busy} />
                {t("No phone")}
              </label>
              </div>
              <Field id={`member-family-type-${draft.key}`} className="member-family-cell-type" label={t("Relationship")} required>
                <Select value={draft.relationshipType} onChange={(event) => updateDraft(draft.key, { relationshipType: event.target.value })} disabled={busy}>
                  {relationshipTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  {customSupportTypes.map((item) => <option key={item.id} value={`CUSTOM_SUPPORT:${item.id}`}>{item.name}</option>)}
                </Select>
              </Field>
              <Field id={`member-family-date-${draft.key}`} className="member-family-cell-date" label={t("Effective from")} required>
                <Input type="date" value={draft.effectiveFrom} max={today()} onChange={(event) => updateDraft(draft.key, { effectiveFrom: event.target.value, error: "" })} required disabled={busy} />
              </Field>
              {drafts.length > 1 && <Button type="button" variant="ghost" className="member-family-remove-row" aria-label={t("Remove family request {index}", { index: index + 1 })} disabled={busy} onClick={() => setDrafts((current) => current.filter((item) => item.key !== draft.key))}>{t("Remove")}</Button>}
            </div>)}
          </div>
          <div className="member-family-request-actions">
            <Button type="button" variant="secondary" disabled={busy || drafts.length >= 25} onClick={() => setDrafts((current) => [...current, newRequestDraft()])}><span aria-hidden="true">+</span> {t("Add another family member")}</Button>
            <Button type="submit" disabled={busy || !membershipId}>{busy ? t("Sending requests...") : drafts.length === 1 ? t("Send family request") : `Send ${drafts.length} family requests`}</Button>
          </div>
        </form>
      </Dialog>}
    </> : <EmptyState title={t("No active EDIR memberships")}>{t("Your family register will be available when your EDIR membership is active.")}</EmptyState>}
  </div>;
}
