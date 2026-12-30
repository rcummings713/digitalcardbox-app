import { UploadGuide } from "./UploadGuide";
import { DevGallery } from "./DevGallery";
import { TemplateImport } from "./TemplateImport";
import { ReviewForm, ReviewNotes } from "./ReviewNotes";
import { ProjectHistory } from "./ProjectHistory";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  artworkAssets,
  collections,
  collectionKeys,
  originals,
  starter,
  type Blueprint,
  type Collection,
} from "../../modules/design/artist";
import { BulkAssignment } from "./BulkAssignment";
import { EnvelopeFace } from "../EnvelopeFace";
import { DesignCanvas } from "../DesignEditor";
import { request } from "../api";
import { Workbench } from "./Workbench";
import "./studio.css";

const api = "/api/admin/studio";
export type Project = {
  id: string;
  revision: number;
  kind: Collection;
  original: string | null;
  stage: "draft" | "review" | "changes" | "published";
  draft: Blueprint;
  creator: string;
  assignee: string | null;
  archived: number;
  trashed: number;
  feedback: string;
  live_id: string | null;
  updated_at: string;
  canReview: boolean;
  reviewOnly: boolean;
};
type Removal = { canHide: boolean; canDelete: boolean; scopes: Collection[] };
type Grant = Removal & {
  canReview?: boolean;
  host_id: string;
  email: string;
  expires_at: string;
  revoked_at: string | null;
  active: boolean;
};
type Workspace = {
  devGallery?: boolean;
  originalsRetired?: boolean;
  collectionEdit?: boolean;
  reviewEnabled?: boolean;
  removal: Removal;
  projects: Project[];
  scopes: Collection[];
  grants: Grant[];
  history: {
    id: string;
    action: string;
    email: string;
    recorded_at: string;
    project: string;
    revision: number;
  }[];
};
type Version = { id: string; edition_no: number; draft: Blueprint; approved_at: string };
export async function studioPost<T>(body: unknown, batchToken?: string) {
  const csrfToken = batchToken ?? (await request<{ csrfToken: string }>("/api/session")).csrfToken;
  return request<T>(api, { method: "POST", body: JSON.stringify(body),
    signal: AbortSignal.timeout(60000) }, csrfToken);
}
const date = (iso: string) => new Date(iso).toLocaleString();
const status = { draft: "Draft", review: "In review", changes: "Changes requested", published: "Published" };
export function Proof({
  draft,
  face = "front",
  play = false,
}: {
  play?: boolean;
  draft: Blueprint;
  face?: import("../../modules/design/folded-card").PanelName | "envelope";
}) {
  if (face === "envelope")
    return (
      <div className="ds-proof" inert>
        {draft.design.envelope && (
          <EnvelopeFace envelope={draft.design.envelope} recipient="Jordan" sender="Alex" preview />
        )}
      </div>
    );
  return (
    <div className="ds-proof" inert>
      <DesignCanvas
        still={!play}
        value={draft.design}
        proof={draft.layers}
        face={draft.kind === "card" ? face : undefined}
      />
    </div>
  );
}

export default function DesignerStudio({ owner, close }: { owner: boolean; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Workspace>();
  const [page, setPage] = useState("Library");
  const [kind, setKind] = useState<Collection>("card");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(24);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [editingGrant, setEditingGrant] = useState<Grant>();
  const [bulkArtist, setBulkArtist] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [versions, setVersions] = useState<Version[]>([]);
  const [face, setFace] = useState<import("../../modules/design/folded-card").PanelName | "envelope">(
    "front",
  );
  const [compare, setCompare] = useState("");
  const [reviewId, setReviewId] = useState("");
  const [play, setPlay] = useState(false);
  const project = data?.projects.find((p) => p.id === selected);
  const review = data?.projects.find((p) => p.id === reviewId);
  const testProject = !owner && data?.devGallery && review && !review.reviewOnly && !review.original &&
    review.creator === review.assignee && !review.trashed;
  const navigate = (tab: string) => {
    setPage(tab);
    setEditingGrant(undefined);
    setBulkArtist("");
    setNotice("");
    setSearch("");
    setFilter("");
    setLimit(24);
    setReviewId("");
    setError("");
  };
  function refresh() {
    setBusy(true);
    setError("");
    void request<Workspace>(api)
      .then((result) => {
        setData(result);
        setKind((k) => (result.scopes.includes(k) ? k : result.scopes[0]));
      })
      .catch((e) => {
        setError(e.message);
        setData(undefined);
      })
      .finally(() => setBusy(false));
  }
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    refresh();
    return () => d.close();
  }, []);
  useEffect(() => {
    setFeedback("");
    setPlay(false);
    setCompare("");
    setFace("front");
    setVersions([]);
    if (!review || !owner) return;
    let active = true;
    void request<Version[]>(api + "/versions/" + review.id)
      .then((rows) => {
        if (active) setVersions(rows);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [review?.id, review?.revision, owner]);
  async function action(body: Record<string, unknown>, edit = false) {
    setError("");
    setBusy(true);
    try {
      setBulkArtist("");
      setNotice("");
      const result = await studioPost<Workspace & { id: string | null }>(body);
      setData(result);
      if (edit && result.id) {
        setSelected(result.id);
        setReviewId("");
      } else if (
        ["delete", "publish", "changes", "submit", "archive", "unarchive", "trash", "recover"].includes(String(body.action))
      ) {
        setReviewId("");
        setSelected("");
        const recovered = body.action === "recover" && result.projects.find(p => p.id === result.id);
        navigate(recovered && recovered.archived ? "Archived" : "Library");
        if (body.action === "publish") setNotice("Template published to the gallery.");
        if (body.action === "changes") setNotice("Changes requested.");
      }
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const mayRemove = review && data?.removal.scopes.includes(review.kind);
  const available = data?.grants.filter((g) => g.active) || [];
  function create(draft: Blueprint, original?: string) {
    void action({ action: "create", draft, original }, true);
  }
  const matches = (name: string) => name.toLowerCase().includes(search.toLowerCase().trim());
  const projects =
    data?.projects.filter(
      (p) =>
        (page === "Trash" ? p.trashed : !p.trashed && (page === "Review" ? p.stage === "review" : page === "Archived" ? p.archived : !p.archived)) &&
        (!p.reviewOnly || page === "Review") &&
        (!filter || p.kind === filter) &&
        matches(
          [p.draft.name, p.draft.category, collections[p.kind], status[p.stage], p.draft.keywords].join(" "),
        ),
    ) || [];
  const unavailable = new Set(data?.projects.filter(p => p.kind === kind && p.archived).map(p => p.original));
  const existing = data?.originalsRetired ? [] : originals(kind).filter((t) => !unavailable.has(t.id) && matches(t.name + " " + t.category));
  const mutate = (p: Project, op: string, extra = {}) =>
    action({ action: op, id: p.id, revision: p.revision, ...extra }, op === "restore");
  const previous = versions.find((v) => v.id === compare) ?? versions[0];
  const baseline = review?.original && originals(review.kind).find((item) => item.id === review.original);
  const original = previous?.draft || (review && baseline ? starter(review.kind, baseline) : undefined);
  const count = data?.projects.filter((p) => p.stage === "review").length ?? 0;
  const tabs = owner
    ? ["Library", "Originals", "Review", "Archived", "Trash", "Artists", "Activity"]
    : ["Library", "Originals", "Review", "Archived"];
  return createPortal(
    <dialog
      ref={dialog}
      aria-label="Designer Studio"
      className="ds-app"
      onCancel={(event) => {
        event.preventDefault();
        if (!project && !busy && page !== "Import" && page !== "DEV") close();
      }}
    >
      {error && (
        <div className="ds-error" role="alert">
          {error}
          <button onClick={() => setError("")}>Dismiss</button>
        </div>
      )}
      {data?.devGallery && page === "DEV" ? (
        <DevGallery back={() => { navigate("Library"); refresh(); }} />
      ) : data && page === "Import" && !project ? (
        <TemplateImport scopes={data.scopes} initial={kind} cancel={() => navigate("Library")}
          create={draft => action({action:"create", draft}, true)} />
      ) : project ? (
        <Workbench
          key={project.id}
          project={project}
          collectionScopes={data?.collectionEdit && !project.canReview
            ? owner || project.creator === project.assignee ? data.scopes : data.removal.scopes
            : undefined}
          saving={busy}
          reviewEnabled={!!data?.reviewEnabled}
          onBack={() => {
            setSelected("");
            if (!project.canReview) navigate("Library");
          }}
          onSave={async (draft, submit) => {
            const op = project.canReview ? "review-save" : submit ? "submit" : "save";
            const ok = await action({ action: op, id: project.id, revision: project.revision, draft });
            if (ok && project.canReview && submit) setSelected("");
            return ok;
          }}
        />
      ) : (
        <>
          <header className="ds-top">
            <strong className="ds-brand">
              <i>✳</i> Designer Studio
            </strong>
            <nav>
              {tabs.filter(tab => tab !== "Originals" || !data?.originalsRetired).map((tab) => (
                <button key={tab} disabled={busy} aria-pressed={page === tab} onClick={() => navigate(tab)}>
                  {tab}
                  {tab === "Review" && !!count && " (" + count + ")"}
                </button>
              ))}
            </nav>
            <button onClick={close}>Close studio ×</button>
          </header>
          <main className="ds-library">
            {!data ? (
              <p>{busy ? "Opening workspace…" : <button onClick={refresh}>Retry</button>}</p>
            ) : review ? (
              <>
                <button onClick={() => setReviewId("")}>← Back to {page.toLowerCase()}</button>
                <h1>{review.draft.name}</h1>
                <div className="ds-inline">
                  <span className="ds-badge">{status[review.stage]}</span>
                  {collections[review.kind]}
                  {review.kind === "card" &&
                    (["front", "insideLeft", "insideRight", "back", "envelope"] as const).map((id, i) => (
                      <button key={id} aria-pressed={face === id} onClick={() => setFace(id)}>
                        {["Front", "Inside left", "Inside right", "Back", "Envelope"][i]}
                      </button>
                    ))}
                </div>
                <div className="ds-review">
                  {original && (
                    <article>
                      <h3>{previous ? "Version " + previous.edition_no : "Original"}
                        {original.kind !== review.kind && " · " + collections[original.kind]}</h3>
                      <Proof draft={original} face={original.kind === "card" ? face : "front"} />
                    </article>
                  )}
                  <article>
                    <h3>Revision {review.revision}</h3>
                    <Proof draft={review.draft} face={face} play={play} />
                    {review.draft.layers.some(l => l.panel===face && l.sequence && !l.hidden) &&
                      <button onClick={() => setPlay(!play)}>{play ? "Show poster" : "Preview animation"}</button>}
                    {review.draft.layers.some(l => l.customerPhoto && !l.hidden) &&
                      <p>Inspect each customer-editable photo in full before approval.</p>}
                  </article>
                  <aside>
                    <h2>Publishing details</h2>
                    <p>
                      {review.draft.category} · {review.draft.detail} {review.draft.tone}{" "}
                      {review.draft.recipient} · {review.draft.keywords}
                    </p>
                    <p>{review.draft.description}</p>
                    <b>Artwork credit</b>
                    <p>{review.draft.credit}</p>
                    <b>Source</b>
                    <p>{review.draft.source}</p>
                    <b>Usage rights</b>
                    <p>
                      {review.draft.rights} {review.draft.cleared ? "✓" : ""}
                    </p>
                    {review.draft.layers.some((layer) => layer.asset && !layer.hidden) && (
                      <details>
                        <summary>Inspect uncropped artwork</summary>
                        <p>
                          Publishing makes these entire files public, including areas outside any crop or
                          mask.
                        </p>
                        {[
                          ...new Set(
                            review.draft.layers
                              .filter((layer) => !layer.hidden && layer.asset)
                              .flatMap(artworkAssets),
                          ),
                        ].map((asset) => (
                          <img
                            key={asset}
                            alt="Uncropped source"
                            loading="lazy"
                            style={{ width: "100%", height: "auto" }}
                            src={api + "/art/" + asset}
                          />
                        ))}
                      </details>
                    )}
                    {review.feedback && <p>Feedback · {review.feedback}</p>}
                    {data.reviewEnabled && <ReviewNotes key={review.id} id={review.id} revision={review.revision} />}
                    {review.canReview && <>
                      <ReviewForm key={review.id} disabled={busy} save={(op, input) => mutate(review, op, input)} />
                      <div className="ds-inline">
                        <button disabled={busy} onClick={() => setSelected(review.id)}>Edit in Designer Studio</button>
                        <button className="ds-primary" disabled={busy} onClick={() => {
                          if (confirm("Publish this revision and its complete visible image files to the public DEV gallery?"))
                            void mutate(review, "publish");
                        }}>Approve and publish</button>
                      </div>
                    </>}
                    <ProjectHistory key={review.id + "/" + review.revision} id={review.id} />
                    {owner && !review.trashed && (
                      <fieldset disabled={busy}>
                        <label>
                          Assigned artist
                          <select
                            value={review.assignee || ""}
                            onChange={(e) => void mutate(review, "assign", { assignee: e.target.value })}
                          >
                            <option value="">Owner only</option>
                            {available
                              .filter((g) => g.scopes.includes(review.kind))
                              .map((g) => (
                                <option key={g.host_id} value={g.host_id}>
                                  {g.email}
                                </option>
                              ))}
                          </select>
                        </label>
                        {!!versions.length && (
                          <label>
                            Compare with
                            <select value={previous?.id} onChange={(e) => setCompare(e.target.value)}>
                              {versions.map((v) => (
                                <option key={v.id} value={v.id}>
                                  Version {v.edition_no} · {date(v.approved_at)}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        {review.stage === "review" && !review.canReview && (
                          <>
                            <button
                              className="ds-primary"
                              onClick={() => {
                                if (
                                  confirm(
                                    "Publish this revision and its complete visible image files to the public gallery?",
                                  )
                                )
                                  void mutate(review, "publish");
                              }}
                            >
                              Approve and publish
                            </button>
                            <label>
                              Revision notes
                              <textarea
                                value={feedback}
                                maxLength={1000}
                                onChange={(e) => setFeedback(e.target.value)}
                              />
                            </label>
                            <button
                              disabled={!feedback.trim()}
                              onClick={() => void mutate(review, "changes", { feedback })}
                            >
                              Request changes
                            </button>
                          </>
                        )}
                        {review.stage !== "review" && previous && (
                              <button
                                onClick={() => {
                                  if (
                                    confirm(
                                      "Replace the current draft with the selected version? Your published version stays live.",
                                    )
                                  )
                                    void mutate(review, "restore", { edition: previous.id });
                                }}
                              >
                                Restore as draft
                              </button>
                        )}
                      </fieldset>
                    )}
                    {testProject && review.stage === "review" && !review.canReview && (
                      <button className="ds-primary" disabled={busy} onClick={() => {
                        if (confirm("Publish this reviewed design and its complete visible images to the public DEV gallery?"))
                          void mutate(review, "publish");
                      }}>Approve and publish in DEV</button>
                    )}
                    {review.trashed ? <>
                      <p>Only the owner can see this project in Trash. Recovering it keeps the listing hidden.</p>
                      {owner && <button disabled={busy} onClick={() => void mutate(review, "recover")}>Recover template</button>}
                    </> : review.stage !== "review" && <>
                      <button onClick={() => setSelected(review.id)}>Edit template</button>
                      <div className="ds-inline">
                        {(review.live_id || review.original) && (owner || testProject || (mayRemove && data.removal.canHide && !review.archived)) && (
                          <button disabled={busy} onClick={() => {
                            if (confirm(review.archived
                              ? "Return this listing to the gallery?"
                              : "Hide this listing from new use? Existing cards and invitations will keep working."))
                              void mutate(review, review.archived ? "unarchive" : "archive");
                          }}>{review.archived ? "Return to gallery" : "Hide from gallery"}</button>
                        )}
                        {(owner || (mayRemove && data.removal.canDelete)) && (
                          <button className="ds-danger" disabled={busy} onClick={() => {
                            if (confirm("Move “" + review.draft.name + "” to Trash? This removes the listing and assignment. Only the owner can recover it. Existing cards and invitations will keep working."))
                              void mutate(review, "delete");
                          }}>Delete template</button>
                        )}
                      </div>
                    </>}
                  </aside>
                </div>
              </>
            ) : page === "Artists" ? (
              <>
                <h1>Artist access</h1>
                <p>
                  Grant collection access first. Then use Bulk assign for existing templates or Manage in the library for a single project.
                </p>
                <form
                  className="ds-access"
                  key={editingGrant?.host_id || "new"}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const f = new FormData(form);
                    void action({
                      action: "grant",
                      accountId: f.get("accountId"),
                      expectedEmail: f.get("email"),
                      scopes: f.getAll("scope"),
                      canHide: f.has("canHide"),
                      canDelete: f.has("canDelete"),
                      ...(data.reviewEnabled ? { canReview: f.has("canReview") } : {}),
                      expiresAt: new Date(String(f.get("expires"))).toISOString(),
                    }).then((ok) => {
                      if (ok) {
                        form.reset();
                        setEditingGrant(undefined);
                        setNotice("Access saved for " + f.get("email") + ".");
                      }
                    });
                  }}
                >
                  <label>
                    Account ID
                    <input required name="accountId" defaultValue={editingGrant?.host_id} readOnly={!!editingGrant} />
                  </label>
                  <label>
                    Verified email
                    <input type="email" required name="email" defaultValue={editingGrant?.email} readOnly={!!editingGrant} />
                  </label>
                  <label>
                    Expires (local time)
                    <input type="datetime-local" name="expires" required defaultValue={editingGrant ?
                      new Date(Date.parse(editingGrant.expires_at) - new Date(editingGrant.expires_at).getTimezoneOffset()*60000).toISOString().slice(0,16) : undefined} />
                  </label>
                  <div>
                    {collectionKeys.map((k) => (
                      <label className="ds-check" key={k}>
                        <input type="checkbox" name="scope" value={k} defaultChecked={editingGrant?.scopes.includes(k)} />
                        {collections[k]}
                      </label>
                    ))}
                  </div>
                  <fieldset className="ds-removal">
                    <legend>Optional permissions</legend>
                    <label className="ds-check"><input type="checkbox" name="canHide" defaultChecked={editingGrant?.canHide} />Hide from gallery</label>
                    <label className="ds-check"><input type="checkbox" name="canDelete" defaultChecked={editingGrant?.canDelete} />Delete to Trash</label>
                    {data.reviewEnabled && <label className="ds-check"><input type="checkbox" name="canReview" defaultChecked={editingGrant?.canReview} />Review and publish submitted templates in DEV</label>}
                  </fieldset>
                  <button className="ds-primary" disabled={busy}>{editingGrant ? "Save permissions" : "Grant or replace access"}</button>
                  {editingGrant && <button type="button" onClick={() => setEditingGrant(undefined)}>Cancel</button>}
                </form>
                <p className="ds-rule">Hide and Delete cover assigned listings. {data.reviewEnabled
                  ? "Review covers submitted templates in the selected collections. " : "The owner publishes and restores templates. "}
                  Replacing access replaces all permissions.</p>
                {notice && <p className="ds-bulk-summary" role="status">{notice}</p>}
                {data.grants.map((g) => (
                  <div key={g.host_id}>
                    <div className="ds-row">
                      <b>{g.email}</b>
                      <span>{g.scopes.map((s) => collections[s]).join(", ")}
                        <br /><small>{[g.canHide && "Hide", g.canDelete && "Delete", data.reviewEnabled && g.canReview && "Review and publish"].filter(Boolean).join(" · ") || "No optional permissions"}</small></span>
                      <span>
                        {g.revoked_at
                          ? "Revoked"
                          : available.includes(g)
                            ? "Expires " + date(g.expires_at)
                            : "Expired"}
                      </span>
                      {available.includes(g) && (
                        <div className="ds-inline">
                        <button disabled={busy} onClick={() => {
                          setBulkArtist("");
                          setEditingGrant(g);
                          setNotice("");
                          requestAnimationFrame(() => dialog.current?.querySelector(".ds-access")?.scrollIntoView({ block: "center" }));
                        }}>Edit access</button>
                        <button className="ds-primary" disabled={busy} onClick={() => {
                          setNotice("");
                          setEditingGrant(undefined);
                          setBulkArtist(g.host_id);
                        }}>Bulk assign</button>
                        <button
                          disabled={busy}
                          onClick={() => { setEditingGrant(undefined); void action({ action: "revoke", accountId: g.host_id }); }}
                        >
                          Revoke access
                        </button>
                        </div>
                      )}
                    </div>
                    {g.active && bulkArtist === g.host_id && <BulkAssignment
                      email={g.email}
                      scopes={g.scopes}
                      dismiss={() => setBulkArtist("")}
                      submit={(scopes, preview) => studioPost({
                        action: preview ? "assign-templates" : "preview-assignment",
                        assignee: g.host_id, scopes, preview,
                      })}
                      complete={count => {
                        setBulkArtist("");
                        setNotice(count + (count === 1 ? " listing assigned to " : " listings assigned to ") + g.email + ". The artist can now refresh Library.");
                        refresh();
                      }}
                    />}
                  </div>
                ))}
              </>
            ) : page === "Activity" ? (
              <>
                <h1>Recent activity</h1>
                {data.history.map((h) => (
                  <div className="ds-row" key={h.id}>
                    <span>{date(h.recorded_at)}</span>
                    <b>{h.email}</b>
                    <span>{h.action}</span>
                    <span>
                      {data.projects.find((p) => p.id === h.project)?.draft.name || h.project}{" "}
                      {h.revision > 0 ? "· r" + h.revision : ""}
                    </span>
                  </div>
                ))}
              </>
            ) : (
              <>
                {notice && <p className="ds-bulk-summary" role="status">{notice}</p>}
                <div className="ds-heading">
                  <h1>
                    {
                      {
                        Library: "Template library",
                        Originals: "Original collection",
                        Review: "In review",
                        Archived: "Hidden designs",
                        Trash: "Trash",
                      }[page]
                    }
                  </h1>
                  <div className="ds-inline">
                    <input
                      aria-label="Search templates"
                      type="search"
                      placeholder="Search designs"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <button onClick={refresh}>Refresh</button>
                    {["Library", "Originals"].includes(page) && (
                      <>
                        <select
                          aria-label="New template collection"
                          value={kind}
                          onChange={(e) => {
                            setKind(e.target.value as Collection);
                            setLimit(24);
                          }}
                        >
                          {data.scopes.map((k) => (
                            <option key={k} value={k}>
                              {collections[k]}
                            </option>
                          ))}
                        </select>
                        <button className="ds-primary" disabled={busy} onClick={() => create(starter(kind))}>
                          ＋ New design
                        </button>
                        <button disabled={busy} onClick={() => navigate("Import")}>Import template</button>
                        <UploadGuide startImport={busy ? undefined : () => navigate("Import")} />
                        {data.devGallery && <button disabled={busy} onClick={() => navigate("DEV")}>Load DEV gallery</button>}
                      </>
                    )}
                  </div>
                </div>
                {page !== "Originals" && (
                  <div className="ds-inline">
                    <button aria-pressed={!filter} onClick={() => setFilter("")}>
                      All collections
                    </button>
                    {data.scopes.map((k) => (
                      <button
                        key={k}
                        aria-pressed={filter === k}
                        onClick={() => {
                          setFilter(k);
                          setKind(k);
                        }}
                      >
                        {collections[k]}
                      </button>
                    ))}
                  </div>
                )}
                {page === "Originals" ? (
                  <>
                    <p>
                      {owner
                        ? "Manage an original to update its gallery entry. Create a copy for a separate listing."
                        : "Copy a template to create a new design in your collection."}
                    </p>
                    <div className="ds-grid">
                      {existing.slice(0, limit).map((t) => {
                        const draft = starter(kind, t);
                        const managed = data.projects.find((p) => p.original === t.id && p.kind === kind);
                        return (
                          <article key={t.id}>
                            <Proof draft={draft} />
                            <h3>{t.name}</h3>
                            <div className="ds-inline">
                              {owner && (
                                <button
                                  disabled={busy}
                                  onClick={() => (managed ? setReviewId(managed.id) : create(draft, t.id))}
                                >
                                  Manage original
                                </button>
                              )}
                              <button
                                disabled={busy}
                                onClick={() => create({ ...draft, name: draft.name + " copy" })}
                              >
                                Copy
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                    {existing.length > limit && (
                      <button onClick={() => setLimit(limit + 24)}>Show more</button>
                    )}
                  </>
                ) : (
                  <>
                    {!projects.length && (
                      <div className="ds-empty">
                        <h2>
                          {search
                            ? "No matching templates"
                            : page === "Library"
                              ? "Start with artwork or a blank design"
                              : "No templates here yet"}
                        </h2>
                        {data.originalsRetired
                          ? <p>Published artist designs are available in the customer galleries.</p>
                          : <button onClick={() => navigate("Originals")}>Browse original collection →</button>}
                      </div>
                    )}
                    <div className="ds-grid">
                      {projects.slice(0, limit).map((p) => (
                        <article key={p.id}>
                          <button
                            aria-label={"Open " + p.draft.name}
                            className="ds-thumb"
                            onClick={() =>
                              p.trashed || p.stage === "review"
                                ? setReviewId(p.id)
                                : setSelected(p.id)
                            }
                          >
                            <Proof draft={p.draft} />
                          </button>
                          <div className="ds-inline">
                            <span className="ds-badge">{p.trashed ? "In Trash" : p.archived ? "Hidden" : status[p.stage]}</span>
                            {p.live_id && !p.archived && p.stage !== "published" ? "Earlier edition live" : ""}
                          </div>
                          <h3>{p.draft.name}</h3>
                          <p>
                            {collections[p.kind]} · {p.draft.category}
                          </p>
                          <div className="ds-inline">
                            <button onClick={() => setReviewId(p.id)}>
                              {p.stage === "review" ? "Review" : "Manage"}
                            </button>
                            {!p.trashed && p.stage !== "review" && <button onClick={() => setSelected(p.id)}>Edit</button>}
                            {!p.trashed && !p.reviewOnly && <button
                              disabled={busy}
                              onClick={() =>
                                create({
                                  ...p.draft,
                                  cleared: false,
                                  name: (p.draft.name + " copy").slice(0, 90),
                                })
                              }
                            >
                              Duplicate
                            </button>}
                          </div>
                        </article>
                      ))}
                    </div>
                    {projects.length > limit && (
                      <button onClick={() => setLimit(limit + 24)}>Show more ({projects.length - limit} remaining)</button>
                    )}
                  </>
                )}
              </>
            )}
          </main>
        </>
      )}
    </dialog>,
    document.body,
  );
}
