"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Dialog, EmptyState, Notice, SectionCard, Select, StatusBadge } from "../../components/ui";
import { ConfirmationDialog } from "../../components/ui/confirmation-dialog";
import { DirectoryTable, DirectoryToolbar } from "../../components/ui/directory";
import { ContentSkeleton } from "../../components/ui/skeleton";
import { useT } from "../../i18n/client";
import type { Translate } from "../../i18n/translate";
import { formatEthiopian } from "../../i18n/ethiopian.ts";

type Product = "EDIR" | "EQUB";
type AccessLevel = "VIEW_ONLY" | "VIEW_AND_EDIT";
type Status = "PENDING" | "REJECTED" | "CANCELLED" | "ACTIVE" | "EXPIRED" | "ENDED";

export type SupportRequest = {
  id: string;
  tenantId: string;
  organizationName: string | null;
  product: Product;
  workspaceId: string;
  workspaceName: string | null;
  organizationCode: string | null;
  accessLevel: AccessLevel;
  durationDays: number | null;
  reason: string;
  status: Status;
  requestedAt: string;
  requestedByName: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  reviewNote: string | null;
  startsAt: string | null;
  expiresAt: string | null;
  endedAt: string | null;
  endedByName: string | null;
};

type SupportWorkspace = { tenantId: string; organizationName: string; product: Product; workspaceId: string; name: string; organizationCode: string; status: string };

const STATUS_LABEL: Record<Status, string> = {
  PENDING: "Waiting for approval",
  REJECTED: "Rejected",
  CANCELLED: "Withdrawn",
  ACTIVE: "Active",
  EXPIRED: "Expired",
  ENDED: "Ended",
};

const STATUS_TONE: Record<Status, string> = {
  PENDING: "PENDING",
  ACTIVE: "ACTIVE",
  REJECTED: "REJECTED",
  CANCELLED: "CANCELLED",
  EXPIRED: "EXPIRED",
  ENDED: "ENDED",
};

function when(value: string | null, t: Translate) {
  return value ? formatEthiopian(value, t.locale === "am" ? "am" : "en", "dateTime", value) : "—";
}

function levelLabel(level: AccessLevel, t: Translate) {
  return level === "VIEW_ONLY" ? t("View only") : t("View and edit");
}

function daysLabel(days: number | null, t: Translate) {
  return days === 1 ? t("1 day") : t("{count} days", { count: days ?? 0 });
}

async function readError(response: Response, fallback: string) {
  const body = await response.json().catch(() => null) as { message?: unknown } | null;
  const message = Array.isArray(body?.message) ? body?.message[0] : body?.message;
  return typeof message === "string" ? message : fallback;
}

async function post(path: string, body?: Record<string, unknown>) {
  return fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

function RequestTimeline({ item, t }: { item: SupportRequest; t: Translate }) {
  return <dl className="support-access-details">
    <div><dt>{t("Reason")}</dt><dd>{item.reason}</dd></div>
    <div><dt>{t("Access")}</dt><dd>{levelLabel(item.accessLevel, t)} · {daysLabel(item.durationDays, t)}</dd></div>
    <div><dt>{t("Requested")}</dt><dd>{when(item.requestedAt, t)}{item.requestedByName ? ` · ${item.requestedByName}` : ""}</dd></div>
    {item.reviewedAt && <div><dt>{item.status === "REJECTED" ? t("Rejected by") : t("Approved by")}</dt><dd>{item.reviewedByName ?? "—"} · {when(item.reviewedAt, t)}</dd></div>}
    {item.reviewNote && <div><dt>{t("Note")}</dt><dd>{item.reviewNote}</dd></div>}
    {item.expiresAt && item.status === "ACTIVE" && <div><dt>{t("Access ends")}</dt><dd>{when(item.expiresAt, t)}</dd></div>}
    {item.endedAt && <div><dt>{item.status === "EXPIRED" ? t("Expired") : t("Ended")}</dt><dd>{when(item.endedAt, t)}{item.endedByName ? ` · ${item.endedByName}` : ""}</dd></div>}
  </dl>;
}

/** Search text and paging for a request table. Searching goes back to the first page. */
function useRequestTable(requests: SupportRequest[], text: (item: SupportRequest) => string) {
  const [search, setSearchValue] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const query = search.trim().toLocaleLowerCase();
  const filtered = query ? requests.filter((item) => text(item).toLocaleLowerCase().includes(query)) : requests;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  return {
    search,
    setSearch: (value: string) => { setSearchValue(value); setPage(1); },
    filtered,
    rows: filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    pagination: {
      currentPage,
      totalPages,
      totalItems: filtered.length,
      pageSize,
      onPageChange: setPage,
      onPageSizeChange: (size: number) => { setPageSize(size); setPage(1); },
    },
  };
}

// ------------------------------------------------------------------ platform administrators

export function PlatformSupportAccess() {
  const t = useT();
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [workspaces, setWorkspaces] = useState<SupportWorkspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<SupportRequest | null>(null);
  const [confirm, setConfirm] = useState<{ item: SupportRequest; action: "cancel" | "end" } | null>(null);
  const table = useRequestTable(requests, (item) => [item.workspaceName, item.organizationName, item.organizationCode, item.product, t(item.product), levelLabel(item.accessLevel, t), t(STATUS_LABEL[item.status]), item.requestedByName, item.reviewedByName, item.reason].filter(Boolean).join(" "));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/platform/support-access", { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) throw new Error(await readError(response, t("Support requests could not be loaded.")));
      const data = await response.json() as { requests: SupportRequest[]; workspaces: SupportWorkspace[] };
      setRequests(data.requests);
      setWorkspaces(data.workspaces);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Support requests could not be loaded."));
    } finally { setLoading(false); }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  async function act(item: SupportRequest, action: "cancel" | "end") {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await post(`/api/platform/support-access/${encodeURIComponent(item.tenantId)}/${encodeURIComponent(item.id)}/${action}`);
      if (!response.ok) throw new Error(await readError(response, t("The change could not be saved.")));
      setNotice(action === "cancel" ? t("The request was withdrawn.") : t("Support access ended."));
      setConfirm(null);
      setSelected(null);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("The change could not be saved."));
    } finally { setBusy(false); }
  }

  if (loading && !requests.length && !workspaces.length) return <ContentSkeleton variant="table" />;

  return <div className="support-access">
    <DirectoryToolbar
      {...(requests.length ? { search: table.search, onSearchChange: table.setSearch, searchPlaceholder: t("Search by organization, code, status or reason") } : {})}
      action={<Button onClick={() => setCreating(true)} disabled={!workspaces.length}>{t("Request access")}</Button>}
    />
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone="success" onDismiss={() => setNotice("")}>{notice}</Notice>}

    <SectionCard>
      {requests.length === 0
        ? <EmptyState title={t("No support requests yet")}>{t("Requests you send appear here with their approval status.")}</EmptyState>
        : <>
        <DirectoryTable caption={t("Support requests")} pagination={table.pagination}>
          <thead><tr><th>{t("Organization")}</th><th>{t("Product")}</th><th>{t("Access")}</th><th>{t("Status")}</th><th>{t("Requested")}</th><th>{t("Access ends")}</th><th><span className="sr-only">{t("Actions")}</span></th></tr></thead>
          <tbody>
            {table.rows.length === 0 && <tr><td colSpan={7}>{t("No requests match your search.")}</td></tr>}
            {table.rows.map((item) => <tr key={item.id} className="support-access__row" tabIndex={0} onClick={() => setSelected(item)} onKeyDown={(event) => { if (event.key === "Enter") setSelected(item); }}>
              <td><strong>{item.workspaceName ?? item.organizationName ?? "—"}</strong>{item.organizationCode && <small className="support-access__code">{item.organizationCode}</small>}</td>
              <td>{t(item.product)}</td>
              <td>{levelLabel(item.accessLevel, t)}<small className="support-access__code">{daysLabel(item.durationDays, t)}</small></td>
              <td><StatusBadge status={STATUS_TONE[item.status]} label={STATUS_LABEL[item.status]} /></td>
              <td>{when(item.requestedAt, t)}</td>
              <td>{item.status === "ACTIVE" ? when(item.expiresAt, t) : "—"}</td>
              <td className="support-access__actions" onClick={(event) => event.stopPropagation()}>
                {item.status === "ACTIVE" && <a className="ui-button ui-button--primary support-access__small" href={`/workspace/${encodeURIComponent(item.tenantId)}/${item.product.toLowerCase()}?${item.product.toLowerCase()}=${encodeURIComponent(item.workspaceId)}`}>{t("Open")}</a>}
                {item.status === "ACTIVE" && <Button className="support-access__small" variant="secondary" disabled={busy} onClick={() => setConfirm({ item, action: "end" })}>{t("End access")}</Button>}
                {item.status === "PENDING" && <Button className="support-access__small" variant="secondary" disabled={busy} onClick={() => setConfirm({ item, action: "cancel" })}>{t("Withdraw")}</Button>}
              </td>
            </tr>)}
          </tbody>
        </DirectoryTable>
        </>}
    </SectionCard>

    {creating && <RequestDialog workspaces={workspaces} requests={requests} onClose={() => setCreating(false)} onCreated={async () => { setCreating(false); setNotice(t("Request sent. The organization's officers have been notified.")); await load(); }} />}
    {selected && <Dialog title={selected.workspaceName ?? selected.organizationName ?? t("Support request")} description={`${t(selected.product)} · ${t(STATUS_LABEL[selected.status])}`} placement="right" onClose={() => setSelected(null)}>
      <RequestTimeline item={selected} t={t} />
    </Dialog>}
    {confirm && <ConfirmationDialog
      title={confirm.action === "end" ? t("End support access?") : t("Withdraw this request?")}
      description={confirm.action === "end" ? t("You will lose access to this organization right away. You can send a new request later.") : t("The officers will no longer be able to approve it.")}
      confirmLabel={confirm.action === "end" ? t("End access") : t("Withdraw")}
      confirmVariant="danger"
      busy={busy}
      onCancel={() => setConfirm(null)}
      onConfirm={() => void act(confirm.item, confirm.action)}
    />}
  </div>;
}

function RequestDialog({ workspaces, requests, onClose, onCreated }: { workspaces: SupportWorkspace[]; requests: SupportRequest[]; onClose: () => void; onCreated: () => Promise<void> }) {
  const t = useT();
  const [product, setProduct] = useState<Product>("EDIR");
  const [workspaceId, setWorkspaceId] = useState("");
  const [accessLevel, setAccessLevel] = useState<AccessLevel>("VIEW_ONLY");
  const [days, setDays] = useState("3");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = useMemo(() => new Set(requests.filter((item) => item.status === "PENDING" || item.status === "ACTIVE").map((item) => item.workspaceId)), [requests]);
  const choices = workspaces.filter((item) => item.product === product);
  const workspace = choices.find((item) => item.workspaceId === workspaceId);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!workspace) { setError(t("Choose an organization.")); return; }
    if (reason.trim().length < 3) { setError(t("Explain what needs to be fixed.")); return; }
    setBusy(true); setError("");
    try {
      const response = await post("/api/platform/support-access", { tenantId: workspace.tenantId, product, workspaceId, accessLevel, durationDays: Number(days), reason: reason.trim() });
      if (!response.ok) throw new Error(await readError(response, t("The request could not be sent.")));
      await onCreated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("The request could not be sent."));
    } finally { setBusy(false); }
  }

  return <Dialog title={t("Request support access")} description={t("The organization's chairperson, secretary or collector must approve this request.")} busy={busy} onClose={onClose}>
    <form className="ui-form" onSubmit={submit}>
      <label>{t("Product")}<Select value={product} onChange={(event) => { setProduct(event.target.value as Product); setWorkspaceId(""); }}>
        <option value="EDIR">{t("EDIR")}</option><option value="EQUB">{t("EQUB")}</option>
      </Select></label>
      <label>{t("Organization")}<Select value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)}>
        <option value="">{t("Choose an organization")}</option>
        {choices.map((item) => <option key={item.workspaceId} value={item.workspaceId} disabled={open.has(item.workspaceId)}>{item.name} ({item.organizationCode}){open.has(item.workspaceId) ? ` — ${t("request already open")}` : ""}</option>)}
      </Select></label>
      <fieldset className="support-access__levels">
        <legend>{t("Access")}</legend>
        <label><input type="radio" name="support-level" checked={accessLevel === "VIEW_ONLY"} onChange={() => setAccessLevel("VIEW_ONLY")} /><span><strong>{t("View only")}</strong><small>{t("See records and settings without changing anything.")}</small></span></label>
        <label><input type="radio" name="support-level" checked={accessLevel === "VIEW_AND_EDIT"} onChange={() => setAccessLevel("VIEW_AND_EDIT")} /><span><strong>{t("View and edit")}</strong><small>{t("Fix records and settings like an officer. Deleting members and approving payouts stay blocked.")}</small></span></label>
      </fieldset>
      <label>{t("How long")}<Select value={days} onChange={(event) => setDays(event.target.value)}>
        {[1, 2, 3, 4, 5, 6, 7].map((value) => <option key={value} value={value}>{daysLabel(value, t)}</option>)}
      </Select></label>
      <label>{t("What needs to be fixed")}<textarea rows={4} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t("For example: the member list shows a wrong contribution balance.")} /></label>
      <small>{reason.length}/1,000</small>
      {error && <p role="alert" className="ui-form-error">{error}</p>}
      <div className="ui-dialog-footer">
        <Button type="button" variant="secondary" onClick={onClose}>{t("Cancel")}</Button>
        <Button type="submit" disabled={busy}>{busy ? t("Sending...") : t("Send request")}</Button>
      </div>
    </form>
  </Dialog>;
}

// ------------------------------------------------------------------ organization officers

export function WorkspaceSupportAccess({ tenantId, product, workspaceId }: { tenantId: string; product: Product; workspaceId: string }) {
  const t = useT();
  const base = `/api/support-access/tenants/${encodeURIComponent(tenantId)}/${product.toLowerCase()}/workspaces/${encodeURIComponent(workspaceId)}`;
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [action, setAction] = useState<{ item: SupportRequest; kind: "approve" | "reject" | "end" } | null>(null);
  const [note, setNote] = useState("");
  const table = useRequestTable(requests, (item) => [item.requestedByName, item.reviewedByName, item.endedByName, levelLabel(item.accessLevel, t), t(STATUS_LABEL[item.status]), item.reason, item.reviewNote].filter(Boolean).join(" "));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(base, { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) throw new Error(await readError(response, t("Support requests could not be loaded.")));
      setRequests((await response.json() as { requests: SupportRequest[] }).requests);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("Support requests could not be loaded."));
    } finally { setLoading(false); }
  }, [base, t]);

  useEffect(() => { void load(); }, [load]);

  async function submit() {
    if (!action) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await post(`${base}/${encodeURIComponent(action.item.id)}/${action.kind}`, action.kind === "reject" ? { note: note.trim() } : undefined);
      if (!response.ok) throw new Error(await readError(response, t("The change could not be saved.")));
      setNotice(action.kind === "approve" ? t("Support access approved.") : action.kind === "reject" ? t("Support request rejected.") : t("Support access ended."));
      setAction(null);
      setNote("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("The change could not be saved."));
    } finally { setBusy(false); }
  }

  if (loading && !requests.length) return <ContentSkeleton variant="table" />;
  const waiting = requests.filter((item) => item.status === "PENDING");
  const active = requests.filter((item) => item.status === "ACTIVE");

  return <div className="support-access">
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice tone="success" onDismiss={() => setNotice("")}>{notice}</Notice>}

    {[...waiting, ...active].map((item) => <SectionCard key={item.id} className={`support-access__card support-access__card--${item.status.toLowerCase()}`}>
      <div className="support-access__card-heading">
        <strong>{item.status === "PENDING" ? t("{name} asks for {level} access for {days}", { name: item.requestedByName ?? t("A platform administrator"), level: levelLabel(item.accessLevel, t).toLowerCase(), days: daysLabel(item.durationDays, t) }) : t("Support access is active")}</strong>
        <StatusBadge status={STATUS_TONE[item.status]} label={STATUS_LABEL[item.status]} />
      </div>
      <RequestTimeline item={item} t={t} />
      <div className="support-access__card-actions">
        {item.status === "PENDING" && <>
          <Button disabled={busy} onClick={() => setAction({ item, kind: "approve" })}>{t("Approve")}</Button>
          <Button variant="secondary" disabled={busy} onClick={() => { setNote(""); setAction({ item, kind: "reject" }); }}>{t("Reject")}</Button>
        </>}
        {item.status === "ACTIVE" && <Button variant="danger" disabled={busy} onClick={() => setAction({ item, kind: "end" })}>{t("End access now")}</Button>}
      </div>
    </SectionCard>)}

    <SectionCard>
      <h3 className="support-access__subheading">{t("History")}</h3>
      {requests.length === 0
        ? <EmptyState title={t("No support requests")}>{t("Requests from platform administrators appear here.")}</EmptyState>
        : <>
        <DirectoryToolbar search={table.search} onSearchChange={table.setSearch} searchPlaceholder={t("Search by name, status or reason")} />
        <DirectoryTable caption={t("Support access history")} pagination={table.pagination}>
          <thead><tr><th>{t("Requested")}</th><th>{t("Requested by")}</th><th>{t("Access")}</th><th>{t("Status")}</th><th>{t("Answered by")}</th><th>{t("Access ends")}</th></tr></thead>
          <tbody>{table.rows.length === 0 && <tr><td colSpan={6}>{t("No requests match your search.")}</td></tr>}{table.rows.map((item) => <tr key={item.id}>
            <td>{when(item.requestedAt, t)}</td>
            <td>{item.requestedByName ?? "—"}</td>
            <td>{levelLabel(item.accessLevel, t)}<small className="support-access__code">{daysLabel(item.durationDays, t)}</small></td>
            <td><StatusBadge status={STATUS_TONE[item.status]} label={STATUS_LABEL[item.status]} /></td>
            <td>{item.reviewedByName ?? "—"}</td>
            <td>{item.endedAt ? when(item.endedAt, t) : item.expiresAt ? when(item.expiresAt, t) : "—"}</td>
          </tr>)}</tbody>
        </DirectoryTable>
        </>}
    </SectionCard>

    {action?.kind === "approve" && <ConfirmationDialog
      title={t("Approve support access?")}
      description={t("{name} will get {level} access to this {product} until {date}. Your name is recorded in the audit log as the approver.", { name: action.item.requestedByName ?? t("The platform administrator"), level: levelLabel(action.item.accessLevel, t).toLowerCase(), product: t(product), date: when(new Date(Date.now() + (action.item.durationDays ?? 1) * 86_400_000).toISOString(), t) })}
      confirmLabel={t("Approve")}
      busy={busy}
      onCancel={() => setAction(null)}
      onConfirm={() => void submit()}
    />}
    {action?.kind === "end" && <ConfirmationDialog
      title={t("End support access now?")}
      description={t("The platform administrator loses access right away. They can send a new request if more work is needed.")}
      confirmLabel={t("End access")}
      confirmVariant="danger"
      busy={busy}
      onCancel={() => setAction(null)}
      onConfirm={() => void submit()}
    />}
    {action?.kind === "reject" && <Dialog title={t("Reject support request")} busy={busy} onClose={() => !busy && setAction(null)}>
      <form className="ui-form" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <label>{t("Note (optional)")}<textarea rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("Tell the platform administrator why.")} /></label>
        <small>{note.length}/500</small>
        <div className="ui-dialog-footer">
          <Button type="button" variant="secondary" onClick={() => setAction(null)}>{t("Cancel")}</Button>
          <Button type="submit" variant="danger" disabled={busy}>{busy ? t("Saving...") : t("Reject request")}</Button>
        </div>
      </form>
    </Dialog>}
  </div>;
}

/** Shown on every page while a platform administrator works inside an organization. */
export function SupportAccessBanner({ role }: { role: string }) {
  const t = useT();
  const viewOnly = /_SUPPORT_VIEW$/.test(role);
  return <div className="support-access-banner" role="status">
    <strong>{t("Platform support access")}</strong>
    <span>{viewOnly
      ? t("View only. You can look but not change anything.")
      : t("View and edit. Deleting members and approving payouts are blocked.")} {t("Everything you do is recorded in this organization's audit log.")}</span>
  </div>;
}
