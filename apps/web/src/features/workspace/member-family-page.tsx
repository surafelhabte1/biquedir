"use client";

import { useState, type FormEvent } from "react";
import type { EdirMemberFamilyPage as FamilyPageData } from "../../../../../packages/contracts/src/platform/member-portal.ts";
import { Button, DataTable, DirectoryToolbar, EmptyState, Field, Input, Notice, Pagination, Select, StatusBadge } from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formatDate } from "../../components/ui/format";

type RequestDraft = { key: string; name: string; relationshipType: string; effectiveFrom: string; error: string };
const today = () => new Date().toISOString().slice(0, 10);
function newRequestDraft(): RequestDraft {
  return { key: crypto.randomUUID(), name: "", relationshipType: "SPOUSE", effectiveFrom: today(), error: "" };
}

const relationshipTypes = [
  ["SPOUSE", "Spouse"],
  ["CHILD", "Child"],
  ["FATHER", "Father"],
  ["MOTHER", "Mother"],
] as const;
const householdRelationshipLabel = "Head of the household";

export function MemberFamilyPage({ tenantId, initialData }: { tenantId: string; initialData: FamilyPageData }) {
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
      name: data.personName || data.memberName,
      relationshipType: "HEAD_OF_HOUSEHOLD",
      effectiveFrom: membership.registeredAt,
      status: membership.headLifeStatus,
      workspaceName: membership.workspaceName,
      memberNumber: membership.memberNumber,
      customSupportTypes: membership.customSupportTypes ?? [],
    },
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
    if (value.startsWith("CUSTOM_SUPPORT:")) {
      return customTypes.find((item) => item.id === value.slice("CUSTOM_SUPPORT:".length))?.name ?? "Custom relationship";
    }
    return relationshipTypes.find(([type]) => type === value)?.[1] ?? value;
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
    const invalid = drafts.some((draft) => draft.name.trim().length < 2 || !draft.effectiveFrom);
    if (invalid) {
      setDrafts((current) => current.map((draft) => ({
        ...draft,
        error: draft.name.trim().length < 2 ? "Enter at least 2 characters for the name." : !draft.effectiveFrom ? "Choose an effective date." : "",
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
          requests: drafts.map(({ name, relationshipType, effectiveFrom }) => ({ relatedPersonName: name.trim(), relationshipType, effectiveFrom })),
        }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(payload?.message || "Your family request could not be submitted.");
      }
      const submittedCount = drafts.length;
      setDrafts([newRequestDraft()]);
      setDialogOpen(false);
      setSuccess(`${submittedCount} family request${submittedCount === 1 ? "" : "s"} sent to your EDIR administrator for review.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your family request could not be submitted.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="ui-workflow member-family-page">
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
            action={<Button type="button" onClick={() => { setError(""); setDialogOpen(true); }}>Add family member</Button>}
          />
        </div>
      {visibleFamilyRows.length ? <DataTable caption="Family members and pending requests">
        <thead><tr><th>EDIR</th><th>Family member</th><th>Relationship</th><th>Effective from</th><th>Status</th></tr></thead>
        <tbody>{visibleFamilyRows.map((row) => <tr key={row.relationshipId}>
          <td>{row.workspaceName}<small className="member-family-index">Index {row.memberNumber}</small></td>
          <td>{row.name}</td>
          <td>{relationshipLabel(row.relationshipType, row.customSupportTypes)}</td>
          <td>{formatDate(row.effectiveFrom)}</td>
          <td><StatusBadge status={row.status} /></td>
        </tr>)}</tbody>
      </DataTable> : <EmptyState title={familyRows.length ? "No matching family members" : "No family members recorded"}>
        {familyRows.length ? "Try another name, EDIR, or relationship." : "Use Add family member to submit a request to your EDIR administrator."}
      </EmptyState>}
      {matchingFamilyRows.length > 0 && <Pagination currentPage={currentPage} totalPages={totalPages} totalItems={matchingFamilyRows.length} pageSize={pageSize} pageSizeOptions={[5, 10, 20, 50]} onPageChange={setCurrentPage} onPageSizeChange={(size) => { setPageSize(size); setCurrentPage(1); }} />}
      </section>

      {dialogOpen && <Dialog title="Request family members" description="Submit one or more requests to your EDIR administrator. Approved relationships are added to your family register." size="wide" busy={busy} onClose={() => setDialogOpen(false)}>
        <form className="member-family-request-form" noValidate onSubmit={(event) => void submit(event)}>
          {data.memberships.length > 1 && <Field id="member-family-membership" label="EDIR membership" required>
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
              <Field id={`member-family-name-${draft.key}`} label="Family member name" required error={draft.error}>
                <Input value={draft.name} onChange={(event) => updateDraft(draft.key, { name: event.target.value, error: "" })} minLength={2} maxLength={300} required disabled={busy} />
              </Field>
              <Field id={`member-family-type-${draft.key}`} label="Relationship" required>
                <Select value={draft.relationshipType} onChange={(event) => updateDraft(draft.key, { relationshipType: event.target.value })} disabled={busy}>
                  {relationshipTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  {customSupportTypes.map((item) => <option key={item.id} value={`CUSTOM_SUPPORT:${item.id}`}>{item.name}</option>)}
                </Select>
              </Field>
              <Field id={`member-family-date-${draft.key}`} label="Effective from" required>
                <Input type="date" value={draft.effectiveFrom} max={today()} onChange={(event) => updateDraft(draft.key, { effectiveFrom: event.target.value, error: "" })} required disabled={busy} />
              </Field>
              {drafts.length > 1 && <Button type="button" variant="ghost" className="member-family-remove-row" aria-label={`Remove family request ${index + 1}`} disabled={busy} onClick={() => setDrafts((current) => current.filter((item) => item.key !== draft.key))}>Remove</Button>}
            </div>)}
          </div>
          <div className="member-family-request-actions">
            <Button type="button" variant="secondary" disabled={busy || drafts.length >= 25} onClick={() => setDrafts((current) => [...current, newRequestDraft()])}><span aria-hidden="true">+</span> Add another family member</Button>
            <Button type="submit" disabled={busy || !membershipId}>{busy ? "Sending requests..." : drafts.length === 1 ? "Send family request" : `Send ${drafts.length} family requests`}</Button>
          </div>
        </form>
      </Dialog>}
    </> : <EmptyState title="No active EDIR memberships">Your family register will be available when your EDIR membership is active.</EmptyState>}
  </div>;
}
