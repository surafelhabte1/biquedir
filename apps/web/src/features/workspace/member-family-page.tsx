"use client";

import { useState, type FormEvent } from "react";
import type { EdirMemberFamilyPage as FamilyPageData } from "../../../../../packages/contracts/src/platform/member-portal.ts";
import { Button, DataTable, DirectorySearchBar, EmptyState, Field, Input, Notice, Pagination, SectionCard, Select, StatusBadge } from "../../components/ui";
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
const statusLabel = (status: string) => status === "SUSPENDED" ? "Inactive" : undefined;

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

  const familyRows = data.memberships.flatMap((membership) => membership.familyMembers.map((familyMember) => ({
    ...familyMember,
    workspaceName: membership.workspaceName,
    memberNumber: membership.memberNumber,
  })));
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const matchingFamilyRows = familyRows.filter((row) =>
    !normalizedSearch
    || row.name.toLocaleLowerCase().includes(normalizedSearch)
    || row.workspaceName.toLocaleLowerCase().includes(normalizedSearch)
    || row.memberNumber.toLocaleLowerCase().includes(normalizedSearch)
    || (relationshipTypes.find(([value]) => value === row.relationshipType)?.[1] ?? row.relationshipType).toLocaleLowerCase().includes(normalizedSearch),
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
      <div className="member-family-toolbar">
        <DirectorySearchBar value={search} onChange={(value) => { setSearch(value); setCurrentPage(1); }} placeholder="Search family members" />
        <Button type="button" onClick={() => { setError(""); setDialogOpen(true); }}>Add family member</Button>
      </div>
      {visibleFamilyRows.length ? <DataTable caption="Family members">
        <thead><tr><th>EDIR</th><th>Family member</th><th>Relationship</th><th>Effective from</th><th>Status</th></tr></thead>
        <tbody>{visibleFamilyRows.map((row) => <tr key={row.relationshipId}>
          <td>{row.workspaceName}<small className="member-family-index">Index {row.memberNumber}</small></td>
          <td>{row.name}</td>
          <td>{relationshipTypes.find(([value]) => value === row.relationshipType)?.[1] ?? row.relationshipType}</td>
          <td>{formatDate(row.effectiveFrom)}</td>
          <td><StatusBadge status={row.status} label={statusLabel(row.status)} /></td>
        </tr>)}</tbody>
      </DataTable> : <EmptyState title={familyRows.length ? "No matching family members" : "No family members recorded"}>
        {familyRows.length ? "Try another name, EDIR, or relationship." : "Use Add family member to submit a request to your EDIR administrator."}
      </EmptyState>}
      {matchingFamilyRows.length > 0 && <Pagination currentPage={currentPage} totalPages={totalPages} totalItems={matchingFamilyRows.length} pageSize={pageSize} pageSizeOptions={[5, 10, 20, 50]} onPageChange={setCurrentPage} onPageSizeChange={(size) => { setPageSize(size); setCurrentPage(1); }} />}

      <SectionCard title="My family requests" description="Track the review status of requests sent to your EDIR administrator.">
        {data.memberships.some((membership) => membership.requests.length > 0) ? data.memberships.map((membership) => membership.requests.length > 0 && <section className="member-family-membership" key={membership.membershipId}>
          <h3>{membership.workspaceName}<span>Index {membership.memberNumber}</span></h3>
          <DataTable caption={`${membership.workspaceName} family requests`}>
            <thead><tr><th>Name</th><th>Relationship</th><th>Submitted</th><th>Status</th><th>Review note</th></tr></thead>
            <tbody>{membership.requests.map((request) => <tr key={request.requestId}>
              <td>{request.relatedPersonName}</td>
              <td>{relationshipTypes.find(([value]) => value === request.relationshipType)?.[1] ?? request.relationshipType}</td>
              <td>{formatDate(request.submittedAt)}</td>
              <td><StatusBadge status={request.status} /></td>
              <td>{request.reviewNote || "—"}</td>
            </tr>)}</tbody>
          </DataTable>
        </section>) : <EmptyState title="No family requests">Requests you submit will appear here.</EmptyState>}
      </SectionCard>

      {dialogOpen && <Dialog title="Request family members" description="Submit one or more requests to your EDIR administrator. Approved relationships are added to your family register." size="wide" busy={busy} onClose={() => setDialogOpen(false)}>
        <form className="member-family-request-form" noValidate onSubmit={(event) => void submit(event)}>
          {data.memberships.length > 1 && <Field id="member-family-membership" label="EDIR membership" required>
            <Select value={membershipId} onChange={(event) => setMembershipId(event.target.value)} disabled={busy}>
              {data.memberships.map((membership) => <option key={membership.membershipId} value={membership.membershipId}>{membership.workspaceName} · Index {membership.memberNumber}</option>)}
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
