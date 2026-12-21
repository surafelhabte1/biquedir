"use client"; import { useT } from "../../i18n/client";
import { addisCalendarDate } from "../../i18n/ethiopian.ts";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { StoredFilePreview } from "../../components/ui/stored-file-preview";
import {
  Button,
  PageHeader,
  SectionCard,
  StatusBadge,
  Field,
  Input,
  Select,
  Tabs,
  Notice,
  Toast,
  EmptyState,
  LoadingState,
  WorkspaceSetupFields,
  DirectoryToolbar,
  Pagination,
  ConfirmationDialog,
} from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { validationFieldErrors, validationMessage } from "../../components/ui/forms";
import { formatDate } from "../../components/ui/format";
import { workspaceFormErrors, workspaceFormPayload, workspaceFormValues } from "../../lib/workspace-form";
import { EdirValidation } from "../../../../../packages/validation/src/index.ts";
import { edirAction } from "./actions";
import { MemberDialog } from "./member-dialog";
import { MemberImportDialog } from "./member-import-dialog";
import { MemberEditDialog } from "./member-edit-dialog";
import { FamilyPanel } from "./family-panel";
import { MembersTable } from "./members-table";
import { Avatar } from "../../components/ui/profile-photo";
import { PhotoRequests } from "./photo-requests";
import { canStartRegistration, personName } from "./workflow-state";
import type { EdirPageData } from "./page-data";
import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";

export function EdirWorkflow({
  tenantId,
  data,
  view,
  after,
  focusMembershipId,
  focusFamilyRequestId,
}: {
  tenantId: string;
  data: EdirPageData;
  view: "overview" | "members";
  after?: string;
  focusMembershipId?: string;
  focusFamilyRequestId?: string;
}) { const t = useT();
  const router = useRouter(),
    [refreshing, startRefresh] = useTransition();
  const [modal, setModal] = useState<"establish" | "member" | "member-import" | "detail" | null>(
    null,
  );
  const [detail, setDetail] = useState<EdirContracts.Membership | null>(null);
  const [editingMemberDetails, setEditingMemberDetails] = useState(false);
  const [familyCount, setFamilyCount] = useState<number | null>(null);
  // Once a family member is added, the member can never be deleted again (even if that family
  // member later dies or is removed), so drop the server's "deletable" for good.
  useEffect(() => {
    if (familyCount !== null && familyCount > 1) setDetail((current) => current?.deletable ? { ...current, deletable: false } : current);
  }, [familyCount]);
  const [memberAction, setMemberAction] = useState<"delete" | "deactivate" | "activate" | null>(null);
  const [memberActionBusy, setMemberActionBusy] = useState(false);
  const [memberActionError, setMemberActionError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [busy, setBusy] = useState(false);
  const [familyBusy, setFamilyBusy] = useState(false);
  const lock = useRef(false);
  const [notification, setNotification] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [toast, setToast] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [memberSearch, setMemberSearch] = useState("");
  const [memberStatusFilter, setMemberStatusFilter] = useState("ALL");
  const [memberTablePage, setMemberTablePage] = useState(1);
  const [memberPageSize, setMemberPageSize] = useState(10);
  const [focusedFamilyRequestId, setFocusedFamilyRequestId] = useState(focusFamilyRequestId);
  const { workspace, actions, members } = data;
  const today = addisCalendarDate();
  const base = `/workspace/${encodeURIComponent(tenantId)}/edir`;
  const query = workspace
    ? `?edir=${encodeURIComponent(workspace.workspaceId)}`
    : "";
  const membersUrl = `${base}/members${query}`;
  const canAdd = canStartRegistration(workspace?.status, actions);
  const memberLimitReached = members?.capacity?.maximum != null
    && members.capacity.activeCount >= members.capacity.maximum;
  const registrationDateRange = members?.capacity ?? null;
  const memberLimitMessage = memberLimitReached
    ? t("This EDIR plan has reached its limit of {maximum} members.", { maximum: members?.capacity?.maximum ?? "" })
    : undefined;
  const addMemberDisabledMessage = memberLimitMessage;
  function refresh() {
    startRefresh(() => router.refresh());
  }
  function close() {
    setModal(null);
    setEditingMemberDetails(false);
    setMemberAction(null);
    setMemberActionError("");
    setDialogError("");
    setErrors({});
  }
  function openMemberAction(action: "delete" | "deactivate" | "activate") {
    setMemberActionError("");
    setMemberAction(action);
  }
  async function runMemberAction() {
    if (!detail || !workspace || !memberAction || memberActionBusy) return;
    const action = memberAction;
    setMemberActionBusy(true);
    setMemberActionError("");
    try {
      const operation = action === "delete" ? "deleteMember" : action === "deactivate" ? "deactivateMember" : "activateMember";
      const result = await edirAction(tenantId, operation, workspace.workspaceId, { membershipId: detail.membershipId });
      if (!result.ok) {
        setMemberActionError(result.message);
        return;
      }
      const name = personName(detail.person);
      if (action === "delete") {
        close();
        setToast(t("{name} was deleted.", { name }));
      } else {
        setMemberAction(null);
        setDetail({ ...detail, status: action === "deactivate" ? "INACTIVE" : "ACTIVE" });
        setToast(t(action === "deactivate" ? "{name} was deactivated." : "{name} was activated.", { name }));
      }
      refresh();
    } catch {
      setMemberActionError(t("We couldn't complete this action. Please try again."));
    } finally {
      setMemberActionBusy(false);
    }
  }
  function openEstablish() {
    setDialogError("");
    setErrors({});
    setModal("establish");
  }
  function validated(event: FormEvent<HTMLFormElement>, operation: "establish" | "configure") {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    let invalid: Record<string, string>;
    if (operation === "establish") {
      invalid = workspaceFormErrors("EDIR", workspaceFormValues(values));
    } else {
      const parsed = EdirValidation.InitialRules.safeParse({
        effectiveDate: String(values.get("effectiveDate") ?? ""),
      });
      invalid = parsed.success ? {} : validationFieldErrors(parsed.error.issues, { effectiveDate: "effective-date" });
      if (!parsed.success && !Object.keys(invalid).length) invalid["effective-date"] = validationMessage(parsed.error.issues);
    }
    setErrors(invalid);
    if (Object.keys(invalid).length) {
      const firstInvalid = event.currentTarget.querySelector<HTMLElement>(`[name="${Object.keys(invalid)[0]}"]`)
        ?? event.currentTarget.querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`);
      firstInvalid?.focus();
      return null;
    }
    return new FormData(event.currentTarget);
  }
  async function mutate(operation: "establish" | "configure", input: unknown) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotification(null);
    setDialogError("");
    try {
      const result = await edirAction(
        tenantId,
        operation,
        workspace?.workspaceId ?? "",
        input,
      );
      if (!result.ok) {
        if (operation === "establish") setDialogError(result.message);
        else setNotification({ tone: "error", text: result.message });
        return;
      }
      if (operation === "establish") {
        close();
        const w = result.value as EdirContracts.Workspace;
        router.push(`${base}?edir=${encodeURIComponent(w.workspaceId)}`);
      } else {
        setNotification({
          tone: "success",
          text: t("Your Edir is active and ready for registration."),
        });
        refresh();
      }
    } catch {
      const message = "We couldn't complete this action. Please try again.";
      if (operation === "establish") setDialogError(message);
      else setNotification({ tone: "error", text: message });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function loadMemberDetail(membershipId: string) {
    setDetail(null);
    setEditingMemberDetails(false);
    setFamilyCount(null);
    setDetailError("");
    setModal("detail");
    setBusy(true);
    try {
      let result = await edirAction(
        tenantId,
        actions.updateMembers ? "memberForUpdate" : "member",
        workspace!.workspaceId,
        { membershipId },
      );
      // The edit view is refused while the EDIR is read-only (expired plan or suspended);
      // the member details are still readable, so show them without editing.
      if (!result.ok && actions.updateMembers)
        result = await edirAction(tenantId, "member", workspace!.workspaceId, { membershipId });
      if (result.ok) setDetail(result.value as EdirContracts.Membership);
      else setDetailError(result.message);
    } catch {
      setDetailError("We couldn't load this membership. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function viewMember(member: EdirContracts.Membership) {
    await loadMemberDetail(member.membershipId);
  }
  useEffect(() => {
    if (view !== "members" || !focusMembershipId || !workspace || !actions.readFamily) return;
    setFocusedFamilyRequestId(focusFamilyRequestId);
    void loadMemberDetail(focusMembershipId);
    // Dashboard deep links should open the requested membership panel on entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusMembershipId, focusFamilyRequestId, view, workspace?.workspaceId]);
  const addButton = canAdd ? (
    <Button onClick={() => setModal("member")} disabled={refreshing || memberLimitReached} title={addMemberDisabledMessage}>
      {t("Add member")}
    </Button>
  ) : undefined;
  function configuration() {
    return (
      <dl className="ui-config-grid">
        <div>
          <dt>{t("Initial membership status")}</dt>
          <dd>{t("Active")}</dd>
        </div>
        <div>
          <dt>{t("Member numbering")}</dt>
          <dd>{t("System-assigned, sequential within this Edir")}</dd>
        </div>
        <div>
          <dt>{t("Joining date")}</dt>
          <dd>{t("Required")}</dd>
        </div>
        {workspace?.rule && (
          <div>
            <dt>{t("Effective from")}</dt>
            <dd>{formatDate(workspace.rule.effectiveFrom, t.locale)}</dd>
          </div>
        )}
      </dl>
    );
  }
  function memberCollection(preview = false) {
    if (!actions.readMembers)
      return (
        <Notice>
          You don't have access to membership records. Contact your
          administrator.
        </Notice>
      );
    if (refreshing) return <LoadingState label={t("Updating members...")} />;
    if (!members)
      return (
        <Notice tone="error">
          We couldn't load members.{" "}
          <Button variant="ghost" onClick={refresh}>
            {t("Try again")}
          </Button>
        </Notice>
      );
    const newestFirst = [...members.memberships].sort(
      (left, right) => Number(right.memberNumber) - Number(left.memberNumber),
    );
    const rows = preview ? newestFirst.slice(0, 5) : newestFirst;
    const memberStatusOptions = [...new Set([...rows.map((member) => member.status), "ACTIVE", "SUSPENDED", "EXITED"])]
      .sort()
      .map((status) => ({ value: status, label: status.replaceAll("_", " ") }));
    const filteredRows = rows.filter((member) => {
      const name = personName(member.person).toLocaleLowerCase();
      const query = memberSearch.trim().toLocaleLowerCase();
      return (!query || name.includes(query) || member.memberNumber.toLocaleLowerCase().includes(query))
        && (memberStatusFilter === "ALL" || member.status === memberStatusFilter);
    });
    return (
      <section className="ui-card edir-members-register" data-slot="card">
        {!preview && actions.updateMembers && workspace && <PhotoRequests tenantId={tenantId} workspaceId={workspace.workspaceId} onDecided={refresh} />}
        {!preview && <div className="platform-management-toolbar">
          <DirectoryToolbar
            search={memberSearch}
            onSearchChange={(value) => { setMemberSearch(value); setMemberTablePage(1); }}
            searchPlaceholder="Search members"
            filters={[{
              id: "member-status",
              label: t("Status"),
              value: memberStatusFilter,
              onChange: (value) => { setMemberStatusFilter(value); setMemberTablePage(1); },
              options: memberStatusOptions,
              allLabel: t("All statuses"),
            }]}
            onClearFilters={() => setMemberStatusFilter("ALL")}
            idPrefix="edir-member-directory"
          />
          {canAdd && <div className="edir-member-directory-actions"><Button variant="secondary" onClick={() => setModal("member-import")} disabled={refreshing || busy || memberLimitReached} title={memberLimitMessage}>{t("Import XLSX")}</Button><Button onClick={() => setModal("member")} disabled={refreshing || busy || memberLimitReached} title={addMemberDisabledMessage}>{t("Add member")}</Button></div>}
        </div>}
        {filteredRows.length ? <MembersTable
          members={preview ? filteredRows : filteredRows.slice((memberTablePage - 1) * memberPageSize, memberTablePage * memberPageSize)}
          onView={(member) => void viewMember(member)}
        /> : <EmptyState title={rows.length ? t("No matching members") : t("No members yet")}>
          {rows.length ? t("Try changing the search or status filter.") : t("Add your first member to begin the Edir register.")}
        </EmptyState>}
        {!preview && filteredRows.length > 0 && <Pagination
          currentPage={memberTablePage}
          totalPages={Math.max(1, Math.ceil(filteredRows.length / memberPageSize))}
          totalItems={filteredRows.length}
          pageSize={memberPageSize}
          pageSizeOptions={[5, 10, 20]}
          onPageChange={setMemberTablePage}
          onPageSizeChange={(size) => { setMemberPageSize(size); setMemberTablePage(1); }}
        />}
        <div className="ui-table-footer">
          {preview ? (
            <a className="ui-button ui-button--ghost" href={membersUrl}>
              {t("View all members")}
            </a>
          ) : (
            <div className="ui-actions">
              {after && (
                <a className="ui-button ui-button--secondary" href={membersUrl}>
                  {t("First page")}
                </a>
              )}
              {members.hasMore && members.nextCursor && (
                <a
                  className="ui-button ui-button--secondary"
                  href={`${membersUrl}&after=${encodeURIComponent(members.nextCursor)}`}
                >
                  Next page
                </a>
              )}
            </div>
          )}
        </div>
      </section>
    );
  }
  return (
    <div aria-busy={refreshing}>
      {view === "overview" && <PageHeader
        eyebrow={workspace ? "EDIR / Overview" : "EDIR"}
        title={t("EDIR dashboard")}
        description={`${workspace?.organizationCode ? t("EDIR code: {organizationCode}. ", { organizationCode: workspace.organizationCode }) : ""}Membership, contributions, governance, and benefits at a glance.`}
        badge={workspace && <StatusBadge status={workspace.status} />}
        actions={
          <>
            {workspace?.status === "ACTIVE" && addButton}
            {actions.establish && workspace && (
              <Button
                variant="secondary"
                disabled={busy || refreshing}
                onClick={openEstablish}
              >
                New Edir
              </Button>
            )}
          </>
        }
      />}
      {data.workspaces.length > 1 && (
        <div className="ui-workspace-control">
          <label htmlFor="edir-workspace">{t("Current Edir")}</label>
          <Select
            id="edir-workspace"
            value={workspace?.workspaceId ?? ""}
            disabled={busy || refreshing}
            onChange={(e) =>
              router.push(
                `${base}${view === "members" ? "/members" : ""}?edir=${encodeURIComponent(e.target.value)}`,
              )
            }
          >
            {!workspace && <option value="">{t("Choose an Edir")}</option>}
            {data.workspaces.map((w) => (
              <option key={w.workspaceId} value={w.workspaceId}>
                {w.name}
              </option>
            ))}
          </Select>
        </div>
      )}
      {notification && (
        <Notice
          tone={notification.tone}
          onDismiss={() => setNotification(null)}
        >
          {notification.text}
        </Notice>
      )}
      {toast && <Toast message={toast} onDismiss={() => setToast("")} />}
      {data.message && (
        <Notice tone="error">
          {data.message}{" "}
          <Button variant="ghost" disabled={refreshing} onClick={refresh}>
            {t("Refresh")}
          </Button>
        </Notice>
      )}
      {!workspace && !data.message && (
        <EmptyState
          title={t("Your Edir starts here")}
          action={
            actions.establish ? (
              <Button onClick={openEstablish}>{t("Establish Edir")}</Button>
            ) : undefined
          }
        >
          Set up your organization, confirm registration settings, and add your
          first member.
          {!actions.establish &&
            " Contact your administrator to establish an Edir."}
        </EmptyState>
      )}
      {workspace?.status === "SETUP" && (
        <div className="ui-setup">
          <ol className="ui-steps" aria-label={t("Edir setup progress")}>
            <li>1. Organization - complete</li>
            <li aria-current="step">2. Registration settings</li>
            <li>3. Ready</li>
          </ol>
          <SectionCard
            title={t("Registration settings")}
            description={t("Confirm how members will be registered.")}
          >
            {configuration()}
            {actions.configure ? (
              <form
                noValidate
                onSubmit={(e) => {
                  const f = validated(e, "configure");
                  if (f)
                    void mutate("configure", {
                      effectiveDate: f.get("effectiveDate"),
                    });
                }}
              >
                <Field required
                  id="effective-date"
                  label={t("Effective from")}
                  hint={t("Choose today or an earlier date. Joining dates must fall on or after this date.")}
                  error={errors["effective-date"]}
                >
                  <Input
                    name="effectiveDate"
                    type="date"
                    required
                    max={today}
                    defaultValue={today}
                    disabled={busy}
                  />
                </Field>
                <div className="ui-dialog-footer">
                  <Button type="submit" disabled={busy}>
                    {busy ? t("Saving...") : t("Save & activate Edir")}
                  </Button>
                </div>
              </form>
            ) : (
              <Notice>
                Your administrator needs to complete registration settings
                before members can be added.
              </Notice>
            )}
          </SectionCard>
        </div>
      )}
      {workspace?.status === "ACTIVE" && (
        <>
          {view === "overview" && <Tabs
            items={[
              {
                label: t("Overview"),
                href: `${base}${query}`,
                current: view === "overview",
              },
              {
                label: t("Members"),
                href: membersUrl,
                current: false,
              },
            ]}
          />}
          {view === "members" && memberCollection()}
        </>
      )}
      {workspace &&
        workspace.status !== "ACTIVE" &&
        workspace.status !== "SETUP" && (
          <Notice>{t("This Edir is not open for registration.")}</Notice>
        )}
      {data.hasMore && (
        <p className="ui-help">{t("Showing the first 20 available Edirs.")}</p>
      )}
      {modal === "establish" && (
        <Dialog
          title={t("Establish an Edir")}
          description={t("Enter your EDIR details and administrator contact.")}
          busy={busy}
          onClose={close}
        >
          {dialogError && <Notice tone="error">{dialogError}</Notice>}
          <form
            noValidate
            onSubmit={(e) => {
              const f = validated(e, "establish");
              if (f)
                void mutate("establish", {
                  ...workspaceFormPayload(f),
                });
            }}
          >
            <WorkspaceSetupFields product="EDIR" idPrefix="edir" errors={errors} disabled={busy} />
            <div className="ui-dialog-footer">
              <Button variant="ghost" disabled={busy} onClick={close}>
                {t("Cancel")}
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? t("Establishing...") : t("Establish Edir")}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
      {modal === "member" && workspace && (
        <MemberDialog
          tenantId={tenantId}
          workspace={workspace}
          actions={actions}
          registrationDateRange={{ minimum: registrationDateRange?.minimumRegistrationDate ?? null, maximum: registrationDateRange?.maximumRegistrationDate ?? null }}
          onClose={close}
          onAdded={(membership) => {
            close();
            setToast(t("Member added (index {memberNumber}). They can set a password at Sign in → Set up your password with OTP.", { memberNumber: membership.memberNumber }));
            refresh();
          }}
          onAlreadyRegistered={() => {
            close();
            setNotification({ tone: "success", text: t("This person is already in the membership register. The list has been refreshed.") });
            refresh();
          }}
        />
      )}
      {modal === "member-import" && workspace && (
        <MemberImportDialog
          tenantId={tenantId}
          workspace={workspace}
          registrationDateRange={{ minimum: registrationDateRange?.minimumRegistrationDate ?? null, maximum: registrationDateRange?.maximumRegistrationDate ?? null }}
          onClose={close}
          onImported={(summary) => {
            close();
            setToast(`Imported ${summary.totalMembers} household ${summary.totalMembers === 1 ? "head" : "heads"} and ${summary.totalFamilyMembers} family ${summary.totalFamilyMembers === 1 ? "member" : "members"}.`);
            refresh();
          }}
        />
      )}
      {modal === "detail" && (
        <Dialog
          title={detail ? personName(detail.person) : t("Membership")}
          description={workspace?.name}
          placement="right"
          size="wide"
          busy={busy || familyBusy}
          onClose={close}
        >
          {busy ? (
            <LoadingState label={t("Loading membership...")} />
          ) : detailError ? (
            <Notice tone="error">{detailError}</Notice>
          ) : (
            detail && (
              <>
                {actions.updateMembers && !editingMemberDetails && <div className="edir-member-detail-toolbar">
                  <Button type="button" variant="secondary" aria-label={t("Edit member information")} onClick={() => setEditingMemberDetails(true)}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5 4 4"/><path d="M4 20h4l11-11a2.1 2.1 0 0 0-4-4L4 16v4Z"/></svg>
                    {t("Edit details")}
                  </Button>
                  {detail.roleEditable !== false && detail.status === "ACTIVE" && <Button type="button" variant="secondary" onClick={() => openMemberAction("deactivate")}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/></svg>
                    {t("Deactivate member")}
                  </Button>}
                  {detail.roleEditable !== false && detail.status === "INACTIVE" && <Button type="button" variant="secondary" onClick={() => openMemberAction("activate")}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>
                    {t("Activate member")}
                  </Button>}
                  {/* Only a member with nothing recorded: no family member ever added, no payments and no
                      other history (checked by the server), holding no office, and with no family member
                      now (the count includes the household head, so 1 means none). */}
                  {detail.deletable === true && detail.role === "MEMBER" && familyCount === 1 && <Button type="button" variant="danger" onClick={() => openMemberAction("delete")}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/></svg>
                    {t("Delete member")}
                  </Button>}
                </div>}
                {editingMemberDetails ? <>
                  <dl className="ui-config-grid edir-member-readonly-fields">
                    <div><dt>{t("Index")}</dt><dd>{detail.memberNumber}</dd></div>
                    <div><dt>{t("Joining date")}</dt><dd>{formatDate(detail.joinDate, t.locale)}</dd></div>
                    <div><dt>{t("Status")}</dt><dd><StatusBadge status={detail.status} /></dd></div>
                  </dl>
                  <MemberEditDialog
                    tenantId={tenantId}
                    membership={detail}
                    roleEditable={detail.roleEditable !== false}
                    onCancel={() => setEditingMemberDetails(false)}
                    onUpdated={(membership) => {
                      // The save response does not repeat these officer-view flags; keep them.
                      setDetail((current) => ({ ...membership, roleEditable: current?.roleEditable, deletable: current?.deletable }));
                      setEditingMemberDetails(false);
                      setNotification({ tone: "success", text: membership.phoneVerificationRequired
                        ? t("Member details updated. The member must verify the new phone number with an SMS code and set a new password before signing in.")
                        : t("Member details updated.") });
                      refresh();
                    }}
                  />
                </> : <dl className="ui-config-grid">
                  <div>
                    <dt>{t("Head of the household")}</dt>
                    <dd className="edir-member-detail-name"><Avatar userId={detail.userId} updatedAt={detail.person.profilePhotoUpdatedAt} name={personName(detail.person)} size={64} />{personName(detail.person)}</dd>
                  </div>
                  {detail.currentHead && <div>
                    <dt>{t("Household successor")}</dt>
                    <dd className="edir-member-detail-name"><Avatar userId={detail.currentHead.userId} updatedAt={detail.currentHead.profilePhotoUpdatedAt} name={personName(detail.currentHead)} size={64} />{personName(detail.currentHead)}</dd>
                  </div>}
                  <div>
                    <dt>{t("Index")}</dt>
                    <dd>{detail.memberNumber}</dd>
                  </div>
                  <div>
                    <dt>{t("Role")}</dt>
                    <dd>{detail.role ? detail.role.charAt(0) + detail.role.slice(1).toLowerCase() : t("Role unavailable")}</dd>
                  </div>
                  <div>
                    <dt>{t("Joining date")}</dt>
                    <dd>{formatDate(detail.joinDate, t.locale)}</dd>
                  </div>
                  <div>
                    <dt>{t("Status")}</dt>
                    <dd>
                      <StatusBadge status={detail.status} />
                    </dd>
                  </div>
                  {/* Contact and ID details are for officers; they stay visible while the EDIR is read-only. */}
                  {(actions.updateMembers || actions.readMembers) && <>
                    {detail.householdPhones ? <>
                      <div><dt>{t("Successor phone number")}</dt><dd>{detail.householdPhones.successorPhone || t("Not provided")}</dd></div>
                      <div><dt>{t("Original household phone number")}</dt><dd>{detail.householdPhones.originalPhone || detail.person.alternatePhone || t("Not provided")}</dd></div>
                    </> : <>
                      <div><dt>{t("Phone")}</dt><dd>{detail.person.phone || t("Not provided")}</dd></div>
                      <div><dt>{t("Additional phone number")}</dt><dd>{detail.person.alternatePhone || t("Not provided")}</dd></div>
                    </>}
                    <div><dt>{t("Email")}</dt><dd>{detail.person.email || "Not provided"}</dd></div>
                    {actions.readFamily && <div><dt>{t("Total family members")}</dt><dd>{familyCount ?? t("Loading...")}</dd></div>}
                    <div><dt>{t("Identifier type")}</dt><dd>{detail.person.identityType || t("Not provided")}</dd></div>
                    <div className="edir-member-id-photo"><dt>{t("ID photo")}</dt><dd>{detail.person.identityValue ? <StoredFilePreview tenantId={tenantId} fileId={detail.person.identityValue} label={t("ID photo")} /> : t("Not provided")}</dd></div>
                  </>}
                </dl>}
                {workspace && (
                  <FamilyPanel
                    key={detail.membershipId}
                    tenantId={tenantId}
                    workspace={workspace}
                    membership={detail}
                    actions={actions}
                    focusRequestId={focusedFamilyRequestId}
                    onBusyChange={setFamilyBusy}
                    onFamilyCountChange={setFamilyCount}
                  />
                )}
              </>
            )
          )}
        </Dialog>
      )}
      {modal === "detail" && memberAction && detail && (
        <ConfirmationDialog
          title={t(memberAction === "delete" ? "Delete member?" : memberAction === "deactivate" ? "Deactivate member?" : "Activate member?")}
          description={personName(detail.person)}
          confirmLabel={t(memberAction === "delete" ? "Delete member" : memberAction === "deactivate" ? "Deactivate member" : "Activate member")}
          confirmVariant={memberAction === "activate" ? "primary" : "danger"}
          busy={memberActionBusy}
          onCancel={() => { setMemberAction(null); setMemberActionError(""); }}
          onConfirm={() => void runMemberAction()}
        >
          {memberAction === "delete" ? <>
            <p>{t("This permanently removes the member and their unpaid contribution charges and penalty fees. It can't be undone.")}</p>
            <p className="ui-muted">{t("Members with payments or other recorded history can't be deleted; deactivate them instead.")}</p>
          </> : memberAction === "deactivate" ? <>
            <p>{t("The member becomes inactive from today. Their family members, payments and history are kept.")}</p>
            <p className="ui-muted">{t("You can activate the member again later.")}</p>
          </> : <p>{t("The member becomes active again from today.")}</p>}
          {memberActionError && <Notice tone="error">{memberActionError}</Notice>}
        </ConfirmationDialog>
      )}
    </div>
  );
}
