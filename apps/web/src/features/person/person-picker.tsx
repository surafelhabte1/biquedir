"use client";
import { useState, type FormEvent } from "react";
import type { PersonCandidate, PersonIdentity, PersonLookupResult } from "../../../../../packages/contracts/src/platform/person";
import { Button, Field, Input, EmptyState, Notice } from "../../components/ui";
import { formErrors } from "../../components/ui/forms";

export function personName(person: PersonCandidate) {
  return person.displayName ?? [person.givenName, person.fatherName, person.grandfatherName].filter(Boolean).join(" ");
}
// The caller owns the domain relationship established after Person selection.
export function PersonPicker({ tenantId, canRead, canCreate, busy, request, onSelected }: {
  tenantId: string; canRead: boolean; canCreate: boolean; busy: boolean;
  request: <T>(url: string, body: unknown) => Promise<T>; onSelected: (person: PersonCandidate) => void;
}) {
  const [step, setStep] = useState<"search" | "create">("search");
  const [result, setResult] = useState<PersonLookupResult>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const persons = `/api/platform/tenants/${encodeURIComponent(tenantId)}/persons`;
  function validated(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const invalid = formErrors(event.currentTarget); setErrors(invalid);
    if (Object.keys(invalid).length) { event.currentTarget.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)?.focus(); return; }
    return new FormData(event.currentTarget);
  }
  return step === "search" ? <>
    {canRead && <form noValidate data-person-find onSubmit={event => {
      const data = validated(event); if (data) void request<PersonLookupResult>(`${persons}/lookup`, { name: String(data.get("name")).trim(), limit: 20 }).then(setResult).catch(() => {});
    }}><div className="ui-search-row"><Field id="person-search" label="Find a person" hint="Search names already recorded for your organization." error={errors["person-search"]}><Input name="name" type="search" required minLength={2} maxLength={200} disabled={busy} autoFocus /></Field><Button disabled={busy}>{busy ? "Searching..." : "Search"}</Button></div></form>}
    {result && !result.candidates.length && <EmptyState title="No matching people">Try another name, or create a person if they are not yet recorded.</EmptyState>}
    {!!result?.candidates.length && <><p className="ui-help">Choose the correct person. A matching name alone does not confirm identity.</p><ul className="ui-candidates">{result.candidates.map(person => <li key={person.personId}><strong>{personName(person)}</strong><Button variant="secondary" disabled={busy} aria-label={`Select ${personName(person)}`} onClick={() => onSelected(person)}>Select</Button></li>)}</ul></>}
    {result?.hasMore && <Notice>More matches are available. Refine the name to narrow your search.</Notice>}
    {canCreate && <div className="ui-dialog-footer"><Button variant="secondary" disabled={busy} onClick={() => { setErrors({}); setStep("create"); }}>Create new person</Button></div>}
  </> : <form noValidate data-person-create onSubmit={event => {
    const data = validated(event); if (!data) return;
    const input = Object.fromEntries(["givenName", "fatherName", "grandfatherName", "phone", "email", "identityType", "identityValue"].filter(key => String(data.get(key) ?? "").trim()).map(key => [key, String(data.get(key)).trim()]));
    if (!!input.identityType !== !!input.identityValue) { setErrors({ "person-identityType": "Enter both identifier type and value, or leave both blank.", "person-identityValue": "Enter both identifier type and value, or leave both blank." }); return; }
    void request<PersonIdentity>(persons, input).then(onSelected).catch(() => {});
  }}><p className="ui-help">Record the person's details. After they are enrolled, they can set up sign-in with their phone and OTP.</p>
    {[
      { title: "Name", fields: [["givenName", "Given name", 200], ["fatherName", "Father name", 200], ["grandfatherName", "Grandfather name", 200]] },
      { title: "Contact", fields: [["phone", "Phone", 13], ["email", "Email", 254]] },
      { title: "Identifier", fields: [["identityType", "Identifier type", 100], ["identityValue", "Identifier value", 200]] },
    ].map(group => <section key={group.title}><h3>{group.title}</h3><div className="ui-form-grid">{group.fields.map(([name, label, length]) => <Field key={name} id={`person-${name}`} label={String(label)} required={name === "givenName" || name === "phone"} optional={name !== "givenName" && name !== "phone"} hint={name === "phone" ? "Use 09XXXXXXXX, 07XXXXXXXX, +2517XXXXXXXX, or +2519XXXXXXXX." : undefined} error={errors[`person-${name}`]}><Input name={String(name)} required={name === "givenName" || name === "phone"} maxLength={Number(length)} type={name === "email" ? "email" : name === "phone" ? "tel" : "text"} inputMode={name === "phone" ? "tel" : undefined} disabled={busy} autoFocus={name === "givenName"} /></Field>)}</div></section>)}
    <div className="ui-dialog-footer"><Button variant="ghost" disabled={busy} onClick={() => { setStep("search"); setErrors({}); }}>Back to search</Button><Button disabled={busy}>{busy ? "Creating..." : "Create & continue"}</Button></div>
  </form>;
}
