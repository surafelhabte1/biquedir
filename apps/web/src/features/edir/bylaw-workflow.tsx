"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  PageHeader,
  SectionCard,
  StatusBadge,
  Field,
  Input,
  Select,
  Notice,
  EmptyState,
  LoadingState,
  DataTable,
} from "../../components/ui";
import { formatDate } from "../../components/ui/format";
import { validationMessage } from "../../components/ui/forms";
import { EdirValidation } from "../../../../../packages/validation/src/index.js";
import { edirAction } from "./actions";
import type { EdirPageData } from "./page-data";
import type { EdirContracts } from "../../../../../packages/contracts/src/index.ts";

export function BylawWorkflow({
  tenantId,
  data,
}: {
  tenantId: string;
  data: EdirPageData;
}) {
  const { workspace, actions } = data,
    router = useRouter();
  const [page, setPage] = useState<EdirContracts.BylawPage | null>(null),
    [detail, setDetail] = useState<EdirContracts.BylawDetail | null>(null);
  const [mode, setMode] = useState<
    "list" | "detail" | "create" | "edit" | "adopt"
  >("list");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [before, setBefore] = useState<string | undefined>(),
    [revision, setRevision] = useState(0),
    lock = useRef(false);
  const base = `/workspace/${encodeURIComponent(tenantId)}/edir`,
    today = new Date().toISOString().slice(0, 10);
  useEffect(() => {
    if (!workspace || !actions.readBylaws) return;
    let active = true;
    setBusy(true);
    setError("");
    setPage(null);
    edirAction(tenantId, "bylaws", workspace.workspaceId, { before })
      .then((result) => {
        if (!active) return;
        if (result.ok) setPage(result.value as EdirContracts.BylawPage);
        else setError(result.message);
      })
      .catch(() => {
        if (active) setError("We couldn't load bylaws. Please try again.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [tenantId, workspace, actions.readBylaws, before, revision]);
  async function open(id: string) {
    if (lock.current || !workspace) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setDetail(null);
    try {
      const result = await edirAction(
        tenantId,
        "bylawDetail",
        workspace.workspaceId,
        { bylawVersionId: id },
      );
      if (result.ok) {
        setDetail(result.value as EdirContracts.BylawDetail);
        setMode("detail");
      } else setError(result.message);
    } catch {
      setError("We couldn't load this bylaw version. Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || lock.current || !workspace) return;
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = new FormData(form),
      body =
        mode === "adopt"
          ? {
              revision: detail!.revision,
              adoptionDate: values.get("adoptionDate"),
              effectiveFrom: values.get("effectiveFrom"),
            }
          : {
              title: String(values.get("title")).trim(),
              body: String(values.get("body")).trim(),
              ...(mode === "edit" ? { revision: detail!.revision } : {}),
            };
    const parsed = (mode === "adopt" ? EdirValidation.BylawAdopt : mode === "edit" ? EdirValidation.BylawDraftUpdate : EdirValidation.BylawContent).safeParse(body);
    if (!parsed.success) {
      setError(validationMessage(parsed.error.issues));
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await edirAction(
        tenantId,
        mode === "adopt"
          ? "bylawAdopt"
          : mode === "edit"
            ? "bylawDraft"
            : "bylawCreate",
        workspace.workspaceId,
        { bylawVersionId: detail?.bylawVersionId, body: parsed.data },
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setMode("list");
      setDetail(null);
      setBefore(undefined);
      setRevision((v) => v + 1);
      setNotice(
        mode === "adopt"
          ? "Bylaw version adopted and effective. Previous governance history is preserved."
          : "Bylaw draft saved. Registration settings are unchanged.",
      );
    } catch {
      setError("We couldn't save this operation. Please try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function back() {
    setMode("list");
    setDetail(null);
    setError("");
    setRevision((v) => v + 1);
  }
  return (
    <div aria-busy={busy}>
      <PageHeader
        eyebrow="EDIR / Governance"
        title="Rules & Bylaws"
        description={
          workspace?.name ??
          "Select an available Edir to view its recorded bylaws."
        }
        actions={
          workspace &&
          actions.readBylaws &&
          actions.manageBylaws &&
          mode === "list" &&
          page &&
          !page.versions.some((v) => v.status === "DRAFT") &&
          !before ? (
            <Button
              disabled={busy}
              onClick={() => {
                setMode("create");
                setError("");
                setNotice("");
              }}
            >
              New bylaw version
            </Button>
          ) : undefined
        }
      />
      {data.workspaces.length > 1 && (
        <div className="ui-workspace-control">
          <label htmlFor="bylaw-workspace">Current Edir</label>
          <Select
            id="bylaw-workspace"
            value={workspace?.workspaceId ?? ""}
            disabled={busy}
            onChange={(e) =>
              router.push(
                `${base}/rules-and-bylaws?edir=${encodeURIComponent(e.target.value)}`,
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
      <p className="ui-help">
        Human governance records are separate from executable{" "}
        <a
          href={`${base}${workspace ? `?edir=${encodeURIComponent(workspace.workspaceId)}` : ""}`}
        >
          Registration settings
        </a>
        . Recording bylaws does not configure membership, contributions or
        benefits.
      </p>
      {data.message && <Notice tone="error">{data.message}</Notice>}
      {notice && (
        <Notice tone="success" onDismiss={() => setNotice("")}>
          {notice}
        </Notice>
      )}
      {error && (
        <Notice tone="error">
          {error}{" "}
          {mode === "list" && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => setRevision((v) => v + 1)}
            >
              Try again
            </Button>
          )}
        </Notice>
      )}
      {workspace && !actions.readBylaws && (
        <Notice>
          Bylaw read access is required. Contact your administrator.
        </Notice>
      )}
      {!workspace && !data.message && (
        <EmptyState title="Choose an Edir">
          Open an established Edir to record its governing bylaws.
        </EmptyState>
      )}
      {workspace && actions.readBylaws && (
        <>
          {busy && <LoadingState label="Loading or saving bylaws..." />}
          {mode === "list" && page && (
            <>
              {page.current && (
                <SectionCard
                  title="Currently effective"
                  description={`Version ${page.current.version} - ${page.current.title}`}
                >
                  <p>
                    Adopted {formatDate(page.current.adoptionDate!)}. Effective
                    from {formatDate(page.current.effectiveFrom!)}.
                  </p>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void open(page.current!.bylawVersionId)}
                  >
                    Read current bylaws
                  </Button>
                </SectionCard>
              )}
              {!page.versions.length ? (
                <EmptyState
                  title={
                    before
                      ? "No versions on this page"
                      : "No Rules & Bylaws recorded yet"
                  }
                >
                  {before
                    ? "Return to the first page."
                    : "Your Edir's real-world bylaws have not yet been recorded in BIQUEDIR. This does not mean the organization has no bylaws."}
                </EmptyState>
              ) : (
                <SectionCard
                  title="Recorded versions"
                  description="Drafts, effective bylaws and preserved historical versions."
                >
                  <DataTable caption="Bylaw versions">
                    <thead>
                      <tr>
                        <th>Version</th>
                        <th>Title</th>
                        <th>Status</th>
                        <th>Effective from</th>
                        <th>Effective until (exclusive)</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {page.versions.map((v) => (
                        <tr key={v.bylawVersionId}>
                          <td>{v.version}</td>
                          <td>{v.title}</td>
                          <td>
                            <StatusBadge status={v.status} />
                          </td>
                          <td>
                            {v.effectiveFrom
                              ? formatDate(v.effectiveFrom)
                              : "Not adopted"}
                          </td>
                          <td>
                            {v.effectiveTo ? formatDate(v.effectiveTo) : "-"}
                          </td>
                          <td>
                            <Button
                              variant="ghost"
                              disabled={busy}
                              onClick={() => void open(v.bylawVersionId)}
                            >
                              View version
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </DataTable>
                </SectionCard>
              )}
              <div className="ui-actions">
                {before && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setBefore(undefined)}
                  >
                    First page
                  </Button>
                )}
                {page.hasMore && page.nextCursor && (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => setBefore(page.nextCursor!)}
                  >
                    Older versions
                  </Button>
                )}
              </div>
            </>
          )}
          {mode === "detail" && detail && (
            <SectionCard
              title={`Version ${detail.version} - ${detail.title}`}
              actions={<StatusBadge status={detail.status} />}
            >
              <dl className="ui-config-grid">
                <div>
                  <dt>Adopted</dt>
                  <dd>
                    {detail.adoptionDate
                      ? formatDate(detail.adoptionDate)
                      : "Not adopted"}
                  </dd>
                </div>
                <div>
                  <dt>Effective from</dt>
                  <dd>
                    {detail.effectiveFrom
                      ? formatDate(detail.effectiveFrom)
                      : "Not adopted"}
                  </dd>
                </div>
                <div>
                  <dt>Effective until (exclusive)</dt>
                  <dd>
                    {detail.effectiveTo ? formatDate(detail.effectiveTo) : "-"}
                  </dd>
                </div>
              </dl>
              <div className="edir-bylaw-body">{detail.body}</div>
              <h3>Recorded actions</h3>
              <ul>
                {detail.history.map((h, i) => (
                  <li key={i}>
                    {h.action.replaceAll("_", " ")} - revision {h.revision},{" "}
                    {formatDate(h.recordedAt)}
                  </li>
                ))}
              </ul>
              {detail.historyHasMore && (
                <p className="ui-help">
                  Showing the latest 100 recorded actions.
                </p>
              )}
              <div className="ui-actions">
                <Button variant="secondary" disabled={busy} onClick={back}>
                  Back to versions
                </Button>
                {detail.status === "DRAFT" && actions.manageBylaws && (
                  <>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => {
                        setMode("edit");
                        setError("");
                      }}
                    >
                      Edit draft
                    </Button>
                    <Button
                      disabled={busy}
                      onClick={() => {
                        setMode("adopt");
                        setError("");
                      }}
                    >
                      Adopt & make effective
                    </Button>
                  </>
                )}
              </div>
            </SectionCard>
          )}
          {(mode === "create" || mode === "edit" || mode === "adopt") && (
            <SectionCard
              title={
                mode === "adopt"
                  ? "Adopt & make effective"
                  : mode === "edit"
                    ? "Edit bylaw draft"
                    : "New bylaw draft"
              }
              description={
                mode === "adopt"
                  ? "Confirm the organization's adoption. Adopted content cannot be edited; amendments require a new version."
                  : "Preserve the organization's own governing text. BIQUEDIR does not execute these clauses."
              }
            >
              <form key={mode} onSubmit={(e) => void save(e)}>
                {mode === "adopt" ? (
                  <>
                    <Field required id="bylaw-adoption" label="Adoption date">
                      <Input
                        name="adoptionDate"
                        type="date"
                        required
                        max={today}
                        defaultValue={today}
                        disabled={busy}
                      />
                    </Field>
                    <Field required
                      id="bylaw-effective"
                      label="Effective from"
                      hint="Initial bylaws may use an earlier date. Later amendments take effect today and must follow the current version. Future scheduling is not supported."
                    >
                      <Input
                        name="effectiveFrom"
                        type="date"
                        required
                        max={today}
                        defaultValue={today}
                        disabled={busy}
                      />
                    </Field>
                  </>
                ) : (
                  <>
                    <Field required id="bylaw-title" label="Title">
                      <Input
                        name="title"
                        required
                        maxLength={200}
                        defaultValue={mode === "edit" ? detail?.title : ""}
                        disabled={busy}
                      />
                    </Field>
                    <Field
                      id="bylaw-body"
                      label="Bylaw content"
                      hint="Plain text, up to 50,000 characters. No automatic conversion to operational settings."
                    >
                      <textarea
                        className="ui-control edir-bylaw-editor"
                        name="body"
                        required
                        maxLength={50000}
                        rows={14}
                        defaultValue={mode === "edit" ? detail?.body : ""}
                        disabled={busy}
                      />
                    </Field>
                  </>
                )}
                <div className="ui-dialog-footer">
                  <Button variant="secondary" disabled={busy} onClick={back}>
                    Back to versions
                  </Button>
                  <Button type="submit" disabled={busy}>
                    {busy
                      ? "Saving..."
                      : mode === "adopt"
                        ? "Confirm adoption"
                        : "Save draft"}
                  </Button>
                </div>
              </form>
            </SectionCard>
          )}
        </>
      )}
    </div>
  );
}
