"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Button,
  EmptyState,
  Field,
  Input,
  LoadingState,
  Notice,
  SectionCard,
  Select,
} from "../../components/ui";
import { Dialog } from "../../components/ui/dialog";

/* ── Types ──────────────────────────────────────────────────── */

type Point = { letter: string; text: string };
type SubArticle = { number: string; text: string; points: Point[] };
type ArticleBody = { subArticles: SubArticle[] };

type Article = {
  articleId: string;
  articleNumber: string;
  title: string;
  body: ArticleBody | { plainText: string } | Record<string, unknown>;
  sortOrder: number;
};

type Version = {
  versionId: string;
  versionNumber: number;
  status: string;
  effectiveFrom: string | null;
  preamble: { plainText?: string } | null;
  createdAt: string;
  articles?: Article[];
};

type RulesData = { documentId: string; title: string } & Version;
type VersionItem = Omit<Version, "articles">;
type Change = { articleNumber: string; change: "added" | "removed" | "modified" | "unchanged"; title: string };

type DraftPoint = { id: string; letter: string; text: string };
type DraftSub = { id: string; number: string; text: string; points: DraftPoint[] };
type DraftArticle = { id: string; number: string; title: string; subs: DraftSub[] };

/* ── Constants ──────────────────────────────────────────────── */

const AMHARIC = ["ሀ","ለ","ሐ","መ","ሠ","ረ","ሰ","ሸ","ቀ","በ","ተ","ቸ","ነ","ኘ","አ","ከ","ወ","ዘ","የ","ደ","ጀ","ገ","ጠ","ጨ","ጰ","ፀ","ፈ","ፐ"];
const amLetter = (i: number) => AMHARIC[i] ?? String(i + 1);
const uid = () => crypto.randomUUID();
const today = () => new Date().toISOString().slice(0, 10);

/* ── API helper ─────────────────────────────────────────────── */

async function api<T>(url: string, body?: unknown, method?: string): Promise<T> {
  const res = await fetch(url, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    credentials: "same-origin",
    cache: "no-store",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let msg: string | undefined;
    try {
      const d = await res.json();
      msg = typeof d?.message === "string" ? d.message
        : Array.isArray(d?.message) ? d.message.join(", ")
        : typeof d?.error === "string" ? d.error
        : undefined;
    } catch {}
    throw new Error(msg ?? `Request failed (${res.status}).`);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/* ── Parse helpers ──────────────────────────────────────────── */

function fmtDate(v: string | null) {
  if (!v) return "—";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString("en-ET", { dateStyle: "medium" });
}

function parseBody(body: unknown): SubArticle[] {
  if (!body || typeof body !== "object") return [];
  const obj = body as Record<string, unknown>;
  if (Array.isArray(obj.subArticles)) return obj.subArticles as SubArticle[];
  if (typeof obj.plainText === "string")
    return obj.plainText.split("\n").filter(Boolean).map((line, i) => ({ number: String(i + 1), text: line, points: [] }));
  return [];
}

function parsePreamble(p: unknown): string {
  if (!p || typeof p !== "object") return "";
  return (p as Record<string, unknown>).plainText as string ?? "";
}

/* ── Draft helpers ──────────────────────────────────────────── */

function emptyArticle(num: string): DraftArticle {
  return { id: uid(), number: num, title: "", subs: [] };
}

function mkSub(artNum: string, idx: number): DraftSub {
  return { id: uid(), number: `${artNum}.${idx + 1}`, text: "", points: [] };
}

function mkPoint(idx: number): DraftPoint {
  return { id: uid(), letter: amLetter(idx), text: "" };
}

function articleToDraft(a: Article): DraftArticle {
  const subs = parseBody(a.body);
  return {
    id: uid(),
    number: a.articleNumber,
    title: a.title,
    subs: subs.map((s, i) => ({
      id: uid(),
      number: s.number || `${a.articleNumber}.${i + 1}`,
      text: s.text,
      points: (s.points || []).map((p, j) => ({ id: uid(), letter: p.letter || amLetter(j), text: p.text })),
    })),
  };
}

function draftToBody(d: DraftArticle): ArticleBody {
  return {
    subArticles: d.subs.map((s) => ({
      number: s.number,
      text: s.text,
      points: s.points.map((p) => ({ letter: p.letter, text: p.text })),
    })),
  };
}

/* ── ArticleFormFields (reusable form for one article) ──────── */

function ArticleFormFields({
  article,
  onChange,
}: {
  article: DraftArticle;
  onChange: (fn: (a: DraftArticle) => DraftArticle) => void;
}) {
  return (
    <div className="rules-article-form">
      <Field required id={`art-title-${article.id}`} label="Title">
        <Input
          value={article.title}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange((a) => ({ ...a, title: e.target.value }))}
          required
          placeholder="Article title"
        />
      </Field>

      <div className="rules-subs-section">
        <div className="rules-subs-header">
          <strong>Sub-articles ({article.subs.length})</strong>
          <Button type="button" variant="ghost" onClick={() => onChange((a) => ({ ...a, subs: [...a.subs, mkSub(a.number, a.subs.length)] }))}>
            + Add sub-article ({article.number}.{article.subs.length + 1})
          </Button>
        </div>

        {article.subs.map((sub) => (
          <div key={sub.id} className="rules-sub-form">
            <div className="rules-sub-row">
              <span className="rules-sub-num">{sub.number}.</span>
              <Input
                value={sub.text}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange((a) => ({
                  ...a,
                  subs: a.subs.map((s) => s.id === sub.id ? { ...s, text: e.target.value } : s),
                }))}
                placeholder="Sub-article text"
              />
              <button
                type="button"
                className="rules-remove-btn"
                title="Remove sub-article"
                onClick={() => onChange((a) => ({
                  ...a,
                  subs: a.subs.filter((s) => s.id !== sub.id).map((s, i) => ({ ...s, number: `${a.number}.${i + 1}` })),
                }))}
              >×</button>
            </div>

            {sub.points.length > 0 && (
              <div className="rules-points-list">
                {sub.points.map((pt) => (
                  <div key={pt.id} className="rules-point-row">
                    <span className="rules-point-letter">{pt.letter})</span>
                    <Input
                      value={pt.text}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange((a) => ({
                        ...a,
                        subs: a.subs.map((s) => s.id === sub.id
                          ? { ...s, points: s.points.map((p) => p.id === pt.id ? { ...p, text: e.target.value } : p) }
                          : s),
                      }))}
                      placeholder="Point text"
                    />
                    <button
                      type="button"
                      className="rules-remove-btn"
                      title="Remove point"
                      onClick={() => onChange((a) => ({
                        ...a,
                        subs: a.subs.map((s) => s.id === sub.id
                          ? { ...s, points: s.points.filter((p) => p.id !== pt.id).map((p, i) => ({ ...p, letter: amLetter(i) })) }
                          : s),
                      }))}
                    >×</button>
                  </div>
                ))}
              </div>
            )}

            <Button
              type="button"
              variant="ghost"
              className="rules-add-point-btn"
              onClick={() => onChange((a) => ({
                ...a,
                subs: a.subs.map((s) => s.id === sub.id
                  ? { ...s, points: [...s.points, mkPoint(s.points.length)] }
                  : s),
              }))}
            >
              + Add point ({amLetter(sub.points.length)})
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Main component ─────────────────────────────────────────── */

export function BylawPage({
  tenantId,
  product,
  workspaceId,
  canManage: canManageProp,
}: {
  tenantId: string;
  product: "equb" | "edir";
  workspaceId: string;
  canManage?: boolean;
}) {
  const canManage = canManageProp ?? product === "equb";
  const base = `/api/${product}/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/rules`;
  const isEdir = product === "edir";

  const [current, setCurrent] = useState<RulesData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [mode, setMode] = useState<"view" | "create">("view");
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [addingArticle, setAddingArticle] = useState(false);
  const [removingArticle, setRemovingArticle] = useState<Article | null>(null);

  const [versions, setVersions] = useState<VersionItem[]>([]);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [viewingVersion, setViewingVersion] = useState<RulesData | null>(null);
  const [changes, setChanges] = useState<Change[]>([]);
  const [nextVersionArticles, setNextVersionArticles] = useState<Article[]>([]);

  const [draftTitle, setDraftTitle] = useState("");
  const [draftPreamble, setDraftPreamble] = useState("");
  const [draftEffective, setDraftEffective] = useState(today());
  const [draftArticles, setDraftArticles] = useState<DraftArticle[]>([emptyArticle("1")]);

  const [editDraft, setEditDraft] = useState<DraftArticle | null>(null);
  const [addDraft, setAddDraft] = useState<DraftArticle | null>(null);

  const gen = useRef(0);

  /* ── Load ── */

  const load = useCallback(async () => {
    const g = ++gen.current;
    setError("");
    try {
      const data = await api<RulesData | null>(base);
      if (g !== gen.current) return;
      const valid = data?.documentId ? data : null;
      setCurrent(valid);
      if (valid) {
        setMode("view");
        setSelectedVersionId(valid.versionId);
        setViewingVersion(null);
        setChanges([]);
        setNextVersionArticles([]);
        try {
          const r = await api<{ versions: VersionItem[] }>(`${base}/versions`);
          if (g === gen.current) setVersions(r.versions ?? []);
        } catch {}
      } else {
        setMode(canManage ? "create" : "view");
      }
    } catch (e: unknown) {
      if (g !== gen.current) return;
      setError(e instanceof Error ? e.message : "Failed to load.");
    } finally {
      if (g === gen.current) setLoaded(true);
    }
  }, [base, canManage]);

  useEffect(() => { load(); }, [load]);

  /* ── Version switching ── */

  async function switchVersion(vid: string) {
    if (!current) return;
    setSelectedVersionId(vid);
    setChanges([]);
    setNextVersionArticles([]);

    if (vid === current.versionId) {
      setViewingVersion(null);
      return;
    }

    setBusy(true);
    try {
      const data = await api<RulesData>(`${base}/versions/${vid}`);
      setViewingVersion(data);
      const idx = versions.findIndex((v) => v.versionId === vid);
      const next = idx > 0 ? versions[idx - 1] : null;
      if (next) {
        try {
          const [diff, nextData] = await Promise.all([
            api<{ changes: Change[] }>(`${base}/compare?from=${vid}&to=${next.versionId}`),
            api<RulesData>(`${base}/versions/${next.versionId}`),
          ]);
          setChanges(diff.changes ?? []);
          setNextVersionArticles(nextData.articles ?? []);
        } catch {}
      }
    } catch { setError("Could not load this version."); }
    finally { setBusy(false); }
  }

  /* ── Publish first version ── */

  async function handlePublish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!draftTitle.trim()) { setError("Enter a document title."); return; }
    if (draftArticles.length === 0) { setError("Add at least one article."); return; }
    if (draftArticles.some((a) => !a.title.trim())) { setError("Every article needs a title."); return; }

    setBusy(true); setError("");
    try {
      await api(base, {
        title: draftTitle.trim(),
        effectiveFrom: draftEffective || undefined,
        preamble: draftPreamble.trim() ? { plainText: draftPreamble.trim() } : undefined,
        articles: draftArticles.map((a) => ({ articleNumber: a.number, title: a.title, body: draftToBody(a) })),
      });
      setNotice("Rules published.");
      setDraftArticles([emptyArticle("1")]);
      setDraftTitle("");
      setDraftPreamble("");
      await load();
    } catch (e: unknown) { setError(e instanceof Error ? e.message : "Failed."); }
    finally { setBusy(false); }
  }

  /* ── Edit article ── */

  async function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingArticle || !editDraft) return;
    if (!editDraft.title.trim()) { setError("Article title is required."); return; }
    setBusy(true); setError("");
    try {
      const result = await api<RulesData>(`${base}/articles/${editingArticle.articleId}`, { title: editDraft.title, body: draftToBody(editDraft) }, "PATCH");
      setCurrent(result);
      setEditingArticle(null);
      setEditDraft(null);
      setSelectedVersionId(result.versionId);
      setViewingVersion(null);
      setChanges([]);
      setNextVersionArticles([]);
      setNotice("Article updated — new version created.");
      try { const r = await api<{ versions: VersionItem[] }>(`${base}/versions`); setVersions(r.versions ?? []); } catch {}
    } catch (e: unknown) { setError(e instanceof Error ? e.message : "Failed."); }
    finally { setBusy(false); }
  }

  /* ── Add article ── */

  async function handleAddArticle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!addDraft) return;
    if (!addDraft.title.trim()) { setError("Article title is required."); return; }
    setBusy(true); setError("");
    try {
      const result = await api<RulesData>(`${base}/articles`, { articleNumber: addDraft.number, title: addDraft.title, body: draftToBody(addDraft) });
      setCurrent(result);
      setAddingArticle(false);
      setAddDraft(null);
      setSelectedVersionId(result.versionId);
      setViewingVersion(null);
      setChanges([]);
      setNextVersionArticles([]);
      setNotice("Article added — new version created.");
      try { const r = await api<{ versions: VersionItem[] }>(`${base}/versions`); setVersions(r.versions ?? []); } catch {}
    } catch (e: unknown) { setError(e instanceof Error ? e.message : "Failed."); }
    finally { setBusy(false); }
  }

  /* ── Remove article ── */

  async function handleRemoveArticle() {
    if (!removingArticle) return;
    setBusy(true); setError("");
    try {
      const result = await api<RulesData>(`${base}/articles/${removingArticle.articleId}`, undefined, "DELETE");
      setCurrent(result);
      setRemovingArticle(null);
      setSelectedVersionId(result.versionId);
      setViewingVersion(null);
      setChanges([]);
      setNextVersionArticles([]);
      setNotice("Article removed — new version created.");
      try { const r = await api<{ versions: VersionItem[] }>(`${base}/versions`); setVersions(r.versions ?? []); } catch {}
    } catch (e: unknown) { setError(e instanceof Error ? e.message : "Failed."); }
    finally { setBusy(false); }
  }

  /* ── Draft article list manipulation (create form) ── */

  function addCreateArticle() {
    setDraftArticles((prev) => [...prev, emptyArticle(String(prev.length + 1))]);
  }

  function removeCreateArticle(id: string) {
    setDraftArticles((prev) => {
      const out = prev.filter((a) => a.id !== id);
      return out.map((a, i) => ({
        ...a,
        number: String(i + 1),
        subs: a.subs.map((s, j) => ({ ...s, number: `${i + 1}.${j + 1}` })),
      }));
    });
  }

  /* ── Helpers ── */

  function changeFor(artNum: string) {
    return changes.find((c) => c.articleNumber === artNum)?.change ?? null;
  }

  function versionLabel(v: VersionItem, i: number) {
    const from = fmtDate(v.effectiveFrom);
    const to = i === 0 ? "present" : fmtDate(versions[i - 1]?.effectiveFrom ?? null);
    const tag = current && v.versionId === current.versionId ? " (Current)" : "";
    return `Version ${v.versionNumber}${tag} — ${from} – ${to}`;
  }

  const isViewingCurrent = !viewingVersion;
  const display = viewingVersion ?? current;
  const displayArticles = display?.articles ?? [];
  const addedInNext = changes.filter((c) => c.change === "added");

  /* ── Render ── */

  if (!loaded) return <LoadingState />;

  return (
    <div aria-busy={busy}>
      {notice && <Notice tone="success" onDismiss={() => setNotice("")}>{notice}</Notice>}
      {error && <Notice tone="error" onDismiss={() => setError("")}>{error}</Notice>}

      {/* ── Empty state ── */}
      {!current && mode !== "create" && (
        <SectionCard>
          {canManage
            ? <EmptyState title="No rules published"><Button onClick={() => setMode("create")}>Add rules</Button></EmptyState>
            : <EmptyState title="No bylaws published">The EDIR administrator has not published bylaws yet.</EmptyState>}
        </SectionCard>
      )}

      {/* ── Create form ── */}
      {canManage && mode === "create" && !current && (
        <form className="rules-create-section" onSubmit={handlePublish} noValidate>
          <SectionCard title="Add Rules">
            <fieldset disabled={busy} className="rules-form">
              <div className="rules-form-row">
                <Field required id="rules-title" label="Document title">
                  <Input value={draftTitle} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDraftTitle(e.target.value)} required placeholder={isEdir ? "የመረዳጃ እድር መተዳደሪያ ደንብ" : "የእቁብ መተዳደሪያ ደንብ"} />
                </Field>
                <Field id="rules-effective" label="Effective date">
                  <Input type="date" value={draftEffective} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDraftEffective(e.target.value)} />
                </Field>
              </div>
              {isEdir && (
                <Field id="rules-preamble" label="መግቢያ / Preamble">
                  <textarea className="ui-control" rows={3} value={draftPreamble} onChange={(e) => setDraftPreamble(e.target.value)} placeholder="እኛ በ... ክፍለ ከተማ ነዋሪ የሆንን..." />
                </Field>
              )}

              {draftArticles.map((article) => (
                <div key={article.id} className="rules-create-card">
                  <div className="rules-create-card-head">
                    <span className="rules-create-card-num">አንቀጽ {article.number}</span>
                    {draftArticles.length > 1 && (
                      <button type="button" className="rules-remove-btn" onClick={() => removeCreateArticle(article.id)}>Remove</button>
                    )}
                  </div>
                  <ArticleFormFields
                    article={article}
                    onChange={(fn) => setDraftArticles((prev) => prev.map((a) => a.id === article.id ? fn(a) : a))}
                  />
                </div>
              ))}

              <div className="ui-actions">
                <Button type="button" variant="secondary" onClick={addCreateArticle}>+ Add article</Button>
                <Button disabled={busy}>{busy ? "Publishing…" : "Publish rules"}</Button>
              </div>
            </fieldset>
          </SectionCard>
        </form>
      )}

      {/* ── Document view ── */}
      {current && mode === "view" && display && (
        <SectionCard
          title={display.title}
          actions={
            isViewingCurrent
            ? canManage && <Button variant="secondary" onClick={() => { setAddDraft(emptyArticle(String((current.articles?.length ?? 0) + 1))); setAddingArticle(true); }}>+ Add article</Button>
              : undefined
          }
        >
          {/* Version dropdown */}
          {versions.length > 1 && (
            <div className="rules-version-bar">
              <Select
                id="rules-version"
                value={selectedVersionId ?? ""}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => void switchVersion(e.target.value)}
              >
                {versions.map((v, i) => (
                  <option key={v.versionId} value={v.versionId}>{versionLabel(v, i)}</option>
                ))}
              </Select>
            </div>
          )}

          {versions.length === 1 && (
            <p className="rules-version-single">Version 1 — Effective {fmtDate(display.effectiveFrom)}</p>
          )}

          {!isViewingCurrent && (
            <Notice tone="info">
              Viewing Version {viewingVersion?.versionNumber}.{" "}
              <button type="button" className="rules-link-btn" onClick={() => void switchVersion(current.versionId)}>Back to current</button>
            </Notice>
          )}

          {/* Preamble */}
          {display.preamble != null && parsePreamble(display.preamble) && (
            <div className="rules-preamble">
              <h3>መግቢያ / Preamble</h3>
              <p>{parsePreamble(display.preamble)}</p>
            </div>
          )}

          {/* Articles */}
          <div className="rules-document">
            {displayArticles.map((article) => {
              const ch = changeFor(article.articleNumber);
              const subs = parseBody(article.body);
              return (
                <div
                  key={article.articleId}
                  className={`rules-doc-article${ch === "modified" ? " rules-doc-article--amended" : ch === "removed" ? " rules-doc-article--removed" : ""}`}
                >
                  <div className="rules-doc-article-head">
                    <h3>
                      <span className="rules-doc-num">አንቀጽ {article.articleNumber}፡</span>{" "}
                      {ch === "removed" ? <span className="rules-doc-removed-title">{article.title}</span> : article.title}
                    </h3>
                    <div className="rules-doc-article-actions">
                      {ch === "modified" && <span className="rules-tag rules-tag--amended">Amended</span>}
                      {ch === "removed" && <span className="rules-tag rules-tag--removed">Removed</span>}
                      {canManage && isViewingCurrent && (
                        <Button variant="ghost" onClick={() => { setEditDraft(articleToDraft(article)); setEditingArticle(article); }}>Edit</Button>
                      )}
                    </div>
                  </div>
                  <div className="rules-doc-body">
                    {subs.map((sub) => (
                      <div key={sub.number} className="rules-doc-sub">
                        <p><strong>{sub.number}.</strong> {sub.text}</p>
                        {sub.points.length > 0 && (
                          <div className="rules-doc-points">
                            {sub.points.map((pt) => (
                              <p key={pt.letter}><span className="rules-doc-point-letter">{pt.letter})</span> {pt.text}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                    {subs.length === 0 && <p className="ui-muted">No sub-articles.</p>}
                  </div>
                </div>
              );
            })}

            {/* Ghost entries for articles added in the next version */}
            {addedInNext.map((r) => {
              const full = nextVersionArticles.find((a) => a.articleNumber === r.articleNumber);
              const subs = full ? parseBody(full.body) : [];
              return (
                <div key={r.articleNumber} className="rules-doc-article rules-doc-article--new">
                  <div className="rules-doc-article-head">
                    <h3>
                      <span className="rules-doc-num">አንቀጽ {r.articleNumber}፡</span>{" "}
                      {r.title}
                    </h3>
                    <div className="rules-doc-article-actions">
                      <span className="rules-tag rules-tag--new">New</span>
                    </div>
                  </div>
                  {subs.length > 0 && (
                    <div className="rules-doc-body">
                      {subs.map((sub) => (
                        <div key={sub.number} className="rules-doc-sub">
                          <p><strong>{sub.number}.</strong> {sub.text}</p>
                          {sub.points.length > 0 && (
                            <div className="rules-doc-points">
                              {sub.points.map((pt) => (
                                <p key={pt.letter}><span className="rules-doc-point-letter">{pt.letter})</span> {pt.text}</p>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}

      {/* ── Edit article dialog ── */}
      {canManage && editingArticle && editDraft && (
        <Dialog title={`Edit አንቀጽ ${editDraft.number}: ${editingArticle.title}`} size="wide" onClose={() => { setEditingArticle(null); setEditDraft(null); }}>
          <form noValidate onSubmit={handleSaveEdit}>
            <fieldset disabled={busy}>
              <ArticleFormFields article={editDraft} onChange={(fn) => setEditDraft((d) => d ? fn(d) : d)} />
              <div className="ui-dialog-footer rules-edit-footer">
                {displayArticles.length > 1 && (
                  <Button type="button" variant="danger" disabled={busy} onClick={() => { setEditingArticle(null); setEditDraft(null); setRemovingArticle(editingArticle); }}>
                    Remove article
                  </Button>
                )}
                <Button disabled={busy}>{busy ? "Saving…" : "Save (creates new version)"}</Button>
              </div>
            </fieldset>
          </form>
        </Dialog>
      )}

      {/* ── Add article dialog ── */}
      {canManage && addingArticle && addDraft && (
        <Dialog title={`Add አንቀጽ ${addDraft.number}`} size="wide" onClose={() => { setAddingArticle(false); setAddDraft(null); }}>
          <form noValidate onSubmit={handleAddArticle}>
            <fieldset disabled={busy}>
              <ArticleFormFields article={addDraft} onChange={(fn) => setAddDraft((d) => d ? fn(d) : d)} />
              <div className="ui-dialog-footer">
                <Button disabled={busy}>{busy ? "Adding…" : "Add article (creates new version)"}</Button>
              </div>
            </fieldset>
          </form>
        </Dialog>
      )}

      {/* ── Remove confirmation dialog ── */}
      {canManage && removingArticle && (
        <Dialog title="Remove article?" onClose={() => setRemovingArticle(null)}>
          <p>
            Remove <strong>አንቀጽ {removingArticle.articleNumber}: {removingArticle.title}</strong>?
          </p>
          <p className="ui-muted">This creates a new version. The article will still be visible in previous versions.</p>
          <div className="ui-dialog-footer">
            <Button variant="secondary" onClick={() => setRemovingArticle(null)}>Cancel</Button>
            <Button variant="danger" disabled={busy} onClick={() => void handleRemoveArticle()}>
              {busy ? "Removing…" : "Remove"}
            </Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
