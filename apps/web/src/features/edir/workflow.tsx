"use client";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  PageHeader,
  SectionCard,
  StatusBadge,
  SummaryMetric,
  Field,
  Input,
  Select,
  Tabs,
  Notice,
  EmptyState,
  LoadingState,
} from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";
import { formErrors } from "../../components/ui/forms";
import { formatDate } from "../../components/ui/format";
import { edirAction } from "./actions";
import { MemberDialog } from "./member-dialog";
import { FamilyPanel } from "./family-panel";
import { MembersTable } from "./members-table";
import { canStartRegistration, personName } from "./workflow-state";
import type { EdirPageData } from "./page-data";
import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";

export function EdirWorkflow({
  tenantId,
  data,
  view,
  after,
}: {
  tenantId: string;
  data: EdirPageData;
  view: "overview" | "members";
  after?: string;
}) {
  const router = useRouter(),
    [refreshing, startRefresh] = useTransition();
  const [modal, setModal] = useState<"establish" | "member" | "detail" | null>(
    null,
  );
  const [detail, setDetail] = useState<EdirContracts.Membership | null>(null);
  const [detailError, setDetailError] = useState("");
  const [busy, setBusy] = useState(false);
  const [familyBusy, setFamilyBusy] = useState(false);
  const lock = useRef(false);
  const [notification, setNotification] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [dialogError, setDialogError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { workspace, actions, members } = data;
  const base = `/workspace/${encodeURIComponent(tenantId)}/edir`;
  const query = workspace
    ? `?edir=${encodeURIComponent(workspace.workspaceId)}`
    : "";
  const membersUrl = `${base}/members${query}`;
  const canAdd = canStartRegistration(workspace?.status, actions);
  function refresh() {
    startRefresh(() => router.refresh());
  }
  function close() {
    setModal(null);
    setDialogError("");
    setErrors({});
  }
  function openEstablish() {
    setDialogError("");
    setErrors({});
    setModal("establish");
  }
  function validated(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = formErrors(event.currentTarget);
    setErrors(invalid);
    if (Object.keys(invalid).length) {
      event.currentTarget
        .querySelector<HTMLElement>(`#${Object.keys(invalid)[0]}`)
        ?.focus();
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
          text: "Your Edir is active and ready for registration.",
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
  async function viewMember(member: EdirContracts.Membership) {
    setDetail(null);
    setDetailError("");
    setModal("detail");
    setBusy(true);
    try {
      const result = await edirAction(
        tenantId,
        "member",
        workspace!.workspaceId,
        { membershipId: member.membershipId },
      );
      if (result.ok) setDetail(result.value as EdirContracts.Membership);
      else setDetailError(result.message);
    } catch {
      setDetailError("We couldn't load this membership. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  const addButton = canAdd ? (
    <Button onClick={() => setModal("member")} disabled={refreshing}>
      Add member
    </Button>
  ) : undefined;
  const today = new Date().toISOString().slice(0, 10);
  function configuration() {
    return (
      <dl className="ui-config-grid">
        <div>
          <dt>Initial membership status</dt>
          <dd>Active</dd>
        </div>
        <div>
          <dt>Member numbering</dt>
          <dd>System-assigned, sequential within this Edir</dd>
        </div>
        <div>
          <dt>Joining date</dt>
          <dd>Required</dd>
        </div>
        {workspace?.rule && (
          <div>
            <dt>Effective from</dt>
            <dd>{formatDate(workspace.rule.effectiveFrom)}</dd>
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
    if (refreshing) return <LoadingState label="Updating members..." />;
    if (!members)
      return (
        <Notice tone="error">
          We couldn't load members.{" "}
          <Button variant="ghost" onClick={refresh}>
            Try again
          </Button>
        </Notice>
      );
    if (!members.memberships.length)
      return (
        <EmptyState
          title={after ? "No members on this page" : "No members yet"}
        >
          {after
            ? "Return to the first page to see current members."
            : "Add your first member to begin your Edir register."}
        </EmptyState>
      );
    const rows = preview
      ? members.memberships.slice(0, 5)
      : members.memberships;
    return (
      <>
        <MembersTable
          members={rows}
          onView={(member) => void viewMember(member)}
        />
        <div className="ui-table-footer">
          <span className="ui-help">
            {preview
              ? `Showing ${rows.length} current member${rows.length === 1 ? "" : "s"}`
              : `${rows.length} member${rows.length === 1 ? "" : "s"} on this page`}
            {members.hasMore && !preview ? " - more available" : ""}
          </span>
          {preview ? (
            <a className="ui-button ui-button--ghost" href={membersUrl}>
              View all members
            </a>
          ) : (
            <div className="ui-actions">
              {after && (
                <a className="ui-button ui-button--secondary" href={membersUrl}>
                  First page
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
      </>
    );
  }
  return (
    <div aria-busy={refreshing}>
      <PageHeader
        eyebrow={
          workspace
            ? `EDIR / ${view === "members" ? "Members" : "Overview"}`
            : "EDIR"
        }
        title={
          view === "members" && workspace
            ? "Members"
            : (workspace?.name ?? "Your Edir")
        }
        description={
          view === "members" && workspace
            ? workspace.name
            : workspace?.status === "SETUP"
              ? "Complete registration settings to get started."
              : workspace
                ? "Your organization's operating overview."
                : "Establish your Edir and start your membership register."
        }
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
      />
      {data.workspaces.length > 1 && (
        <div className="ui-workspace-control">
          <label htmlFor="edir-workspace">Current Edir</label>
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
            {!workspace && <option value="">Choose an Edir</option>}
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
      {data.message && (
        <Notice tone="error">
          {data.message}{" "}
          <Button variant="ghost" disabled={refreshing} onClick={refresh}>
            Refresh
          </Button>
        </Notice>
      )}
      {!workspace && !data.message && (
        <EmptyState
          title="Your Edir starts here"
          action={
            actions.establish ? (
              <Button onClick={openEstablish}>Establish Edir</Button>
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
          <ol className="ui-steps" aria-label="Edir setup progress">
            <li>1. Organization - complete</li>
            <li aria-current="step">2. Registration settings</li>
            <li>3. Ready</li>
          </ol>
          <SectionCard
            title="Registration settings"
            description="Confirm how members will be registered."
          >
            {configuration()}
            {actions.configure ? (
              <form
                noValidate
                onSubmit={(e) => {
                  const f = validated(e);
                  if (f)
                    void mutate("configure", {
                      effectiveDate: f.get("effectiveDate"),
                    });
                }}
              >
                <Field
                  id="effective-date"
                  label="Effective from"
                  hint="Choose today or an earlier date. Joining dates must fall on or after this date."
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
                    {busy ? "Saving..." : "Save & activate Edir"}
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
          <Tabs
            items={[
              {
                label: "Overview",
                href: `${base}${query}`,
                current: view === "overview",
              },
              {
                label: "Members",
                href: membersUrl,
                current: view === "members",
              },
            ]}
          />
          {view === "overview" && (
            <>
              <div className="ui-summary">
                <SummaryMetric
                  label={members?.hasMore ? "Members recorded" : "Members"}
                  value={
                    members
                      ? `${members.memberships.length}${members.hasMore ? "+" : ""}`
                      : "Unavailable"
                  }
                  hint={
                    members?.hasMore
                      ? "First 20 records; open Members to browse."
                      : "Current membership register"
                  }
                />
                <SummaryMetric
                  label="Registration"
                  value={workspace.rule ? "Open" : "Not configured"}
                  hint={
                    workspace.rule
                      ? `Registration settings version ${workspace.rule.version}`
                      : "Effective settings are required"
                  }
                />
              </div>
              <SectionCard
                title="Registration configuration"
                description="Settings currently in effect."
              >
                {workspace.rule ? (
                  configuration()
                ) : (
                  <Notice tone="error">
                    Effective registration settings are unavailable.
                  </Notice>
                )}
              </SectionCard>
              <SectionCard
                title="Current members"
                description="A preview of your membership register."
              >
                {memberCollection(true)}
              </SectionCard>
            </>
          )}
          {view === "members" && (
            <SectionCard
              title="Membership register"
              description="People registered in this Edir."
            >
              {memberCollection()}
            </SectionCard>
          )}
        </>
      )}
      {workspace &&
        workspace.status !== "ACTIVE" &&
        workspace.status !== "SETUP" && (
          <Notice>This Edir is not open for registration.</Notice>
        )}
      {data.hasMore && (
        <p className="ui-help">Showing the first 20 available Edirs.</p>
      )}
      {modal === "establish" && (
        <Dialog
          title="Establish an Edir"
          description="Start with your organization's name."
          busy={busy}
          onClose={close}
        >
          {dialogError && <Notice tone="error">{dialogError}</Notice>}
          <form
            noValidate
            onSubmit={(e) => {
              const f = validated(e);
              if (f)
                void mutate("establish", {
                  name: String(f.get("name")).trim(),
                });
            }}
          >
            <Field id="edir-name" label="Edir name" error={errors["edir-name"]}>
              <Input
                name="name"
                required
                maxLength={200}
                disabled={busy}
                autoFocus
              />
            </Field>
            <div className="ui-dialog-footer">
              <Button variant="ghost" disabled={busy} onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Establishing..." : "Establish Edir"}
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
          onClose={close}
          onAdded={(membership) => {
            close();
            setNotification({
              tone: "success",
              text: `Member added to your Edir. Assigned member number: ${membership.memberNumber}.`,
            });
            refresh();
          }}
        />
      )}
      {modal === "detail" && (
        <Dialog
          title="Membership"
          description={workspace?.name}
          busy={busy || familyBusy}
          onClose={close}
        >
          {busy ? (
            <LoadingState label="Loading membership..." />
          ) : detailError ? (
            <Notice tone="error">{detailError}</Notice>
          ) : (
            detail && (
              <>
                <dl className="ui-config-grid">
                  <div>
                    <dt>Member</dt>
                    <dd>{personName(detail.person)}</dd>
                  </div>
                  <div>
                    <dt>Member number</dt>
                    <dd>{detail.memberNumber}</dd>
                  </div>
                  <div>
                    <dt>Joining date</dt>
                    <dd>{formatDate(detail.joinDate)}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      <StatusBadge status={detail.status} />
                    </dd>
                  </div>
                </dl>
                {workspace && (
                  <FamilyPanel
                    key={detail.membershipId}
                    tenantId={tenantId}
                    workspace={workspace}
                    membership={detail}
                    actions={actions}
                    onBusyChange={setFamilyBusy}
                  />
                )}
              </>
            )
          )}
        </Dialog>
      )}
    </div>
  );
}
