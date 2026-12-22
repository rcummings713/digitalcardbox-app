import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  collections,
  collectionKeys,
  originals,
  categories,
  type Blueprint,
  type Collection,
} from "../../modules/design/artist";
import { createDesign } from "../../modules/design/contracts";
import { cardCategory } from "../../modules/media/card-occasions";
import { templateDetail } from "../../modules/media/template-detail";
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
  feedback: string;
  live_id: string | null;
  updated_at: string;
};
type Grant = {
  host_id: string;
  email: string;
  scopes: Collection[];
  expires_at: string;
  revoked_at: string | null;
  active: boolean;
};
type Workspace = {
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
export async function studioPost<T>(body: unknown) {
  const { csrfToken } = await request<{ csrfToken: string }>("/api/session");
  return request<T>(api, { method: "POST", body: JSON.stringify(body) }, csrfToken);
}
const date = (iso: string) => new Date(iso).toLocaleString();
const status = { draft: "Draft", review: "In review", changes: "Changes requested", published: "Published" };
type Original = ReturnType<typeof originals>[number];
export function starter(kind: Collection, item?: Original): Blueprint {
  const card = kind === "card";
  const category = item
    ? card
      ? cardCategory(item.category)
      : item.category
    : card
      ? "Birthday"
      : "Wedding";
  const design = createDesign(
    card ? "card" : "invitation",
    category,
    item?.id || (card ? "blank" : "botanical"),
    kind === "save-the-date" ? kind : undefined,
  );
  if (!item) {
    design.template = "blank";
    design.background = "#fffaf2";
    if (card)
      design.blocks = design.blocks.map((b) =>
        b.id === "cover-greeting" ? { ...b, text: "Happy birthday", font: "playfair-display" } : b,
      );
  }
  const tone = item && "tone" in item ? item.tone : "Heartfelt";
  return {
    ...(card
      ? {
          tone:
            tone === "Witty" || tone === "Cheeky"
              ? "Funny"
              : tone === "Cute"
                ? "Sweet"
                : tone === "Faith"
                  ? "Faith"
                  : "Heartfelt",
          recipient: "Anyone",
        }
      : {}),
    name: item?.name || "Untitled design",
    kind,
    category: categories(kind).includes(category) ? category : categories(kind)[0],
    description: item?.description || "",
    detail: item ? templateDetail(item) : "Balanced",
    keywords: "",
    design,
    layers: [],
    credit: item ? "TheDigitalCardBox" : "",
    source: item ? "Original catalog · " + item.id : "",
    rights: "",
    cleared: false,
  };
}
export function Proof({
  draft,
  face = "front",
}: {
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
        still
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
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [versions, setVersions] = useState<Version[]>([]);
  const [face, setFace] = useState<import("../../modules/design/folded-card").PanelName | "envelope">(
    "front",
  );
  const [compare, setCompare] = useState("");
  const [reviewId, setReviewId] = useState("");
  const project = data?.projects.find((p) => p.id === selected);
  const review = data?.projects.find((p) => p.id === reviewId);
  const navigate = (tab: string) => {
    setPage(tab);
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
      const result = await studioPost<Workspace & { id: string | null }>(body);
      setData(result);
      if (edit && result.id) {
        setSelected(result.id);
        setReviewId("");
      } else if (
        ["delete", "publish", "changes", "submit", "archive", "unarchive"].includes(String(body.action))
      ) {
        setReviewId("");
        setSelected("");
        navigate("Library");
      }
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const available = data?.grants.filter((g) => g.active) || [];
  function create(draft: Blueprint, original?: string) {
    void action({ action: "create", draft, original }, true);
  }
  const matches = (name: string) => name.toLowerCase().includes(search.toLowerCase().trim());
  const projects =
    data?.projects.filter(
      (p) =>
        (page === "Review" ? p.stage === "review" : page === "Archived" ? p.archived : !p.archived) &&
        (!filter || p.kind === filter) &&
        matches(
          [p.draft.name, p.draft.category, collections[p.kind], status[p.stage], p.draft.keywords].join(" "),
        ),
    ) || [];
  const existing = originals(kind).filter((t) => matches(t.name + " " + t.category));
  const mutate = (p: Project, op: string, extra = {}) =>
    action({ action: op, id: p.id, revision: p.revision, ...extra }, op === "restore");
  const previous = versions.find((v) => v.id === compare) ?? versions[0];
  const baseline = review?.original && originals(review.kind).find((item) => item.id === review.original);
  const original = previous?.draft || (review && baseline ? starter(review.kind, baseline) : undefined);
  const count = data?.projects.filter((p) => p.stage === "review").length ?? 0;
  const tabs = owner
    ? ["Library", "Originals", "Review", "Archived", "Artists", "Activity"]
    : ["Library", "Originals", "Review"];
  return createPortal(
    <dialog
      ref={dialog}
      aria-label="Designer Studio"
      className="ds-app"
      onCancel={(event) => {
        event.preventDefault();
        if (!project && !busy) close();
      }}
    >
      {error && (
        <div className="ds-error" role="alert">
          {error}
          <button onClick={() => setError("")}>Dismiss</button>
        </div>
      )}
      {project ? (
        <Workbench
          key={project.id}
          project={project}
          saving={busy}
          onBack={() => {
            setSelected("");
            navigate("Library");
          }}
          onSave={(draft, submit) =>
            action({ action: submit ? "submit" : "save", id: project.id, revision: project.revision, draft })
          }
        />
      ) : (
        <>
          <header className="ds-top">
            <strong className="ds-brand">
              <i>✳</i> Designer Studio
            </strong>
            <nav>
              {tabs.map((tab) => (
                <button key={tab} aria-pressed={page === tab} onClick={() => navigate(tab)}>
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
                      <h3>{previous ? "Version " + previous.edition_no : "Original"}</h3>
                      <Proof draft={original} face={face} />
                    </article>
                  )}
                  <article>
                    <h3>Revision {review.revision}</h3>
                    <Proof draft={review.draft} face={face} />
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
                              .map((layer) => layer.asset),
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
                    {owner && (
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
                        {review.stage === "review" ? (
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
                        ) : (
                          <>
                            {previous && (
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
                            {(review.live_id || review.original) && (
                              <button
                                onClick={() => {
                                  if (
                                    confirm(
                                      review.archived
                                        ? "Return to the gallery?"
                                        : "Remove from the public gallery? Saved designs will remain available.",
                                    )
                                  )
                                    void mutate(review, review.archived ? "unarchive" : "archive");
                                }}
                              >
                                {review.archived ? "Return to gallery" : "Archive"}
                              </button>
                            )}
                          </>
                        )}
                      </fieldset>
                    )}
                    {review.stage !== "review" && (
                      <button onClick={() => setSelected(review.id)}>Edit template</button>
                    )}
                    {review.stage !== "review" &&
                      !review.live_id &&
                      (owner || review.creator === review.assignee) && (
                        <button
                          disabled={busy}
                          onClick={() => {
                            if (confirm("Permanently delete this unpublished draft?"))
                              void mutate(review, "delete");
                          }}
                        >
                          Delete draft
                        </button>
                      )}
                  </aside>
                </div>
              </>
            ) : page === "Artists" ? (
              <>
                <h1>Artist access</h1>
                <p>
                  Use a verified account with an authenticator. Assign existing projects from the library.
                </p>
                <form
                  className="ds-access"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const f = new FormData(form);
                    void action({
                      action: "grant",
                      accountId: f.get("accountId"),
                      expectedEmail: f.get("email"),
                      scopes: f.getAll("scope"),
                      expiresAt: new Date(String(f.get("expires"))).toISOString(),
                    }).then((ok) => {
                      if (ok) form.reset();
                    });
                  }}
                >
                  <label>
                    Account ID
                    <input required name="accountId" />
                  </label>
                  <label>
                    Verified email
                    <input type="email" required name="email" />
                  </label>
                  <label>
                    Expires (local time)
                    <input type="datetime-local" name="expires" required />
                  </label>
                  <div>
                    {collectionKeys.map((k) => (
                      <label className="ds-check" key={k}>
                        <input type="checkbox" name="scope" value={k} />
                        {collections[k]}
                      </label>
                    ))}
                  </div>
                  <button className="ds-primary" disabled={busy}>
                    Grant or replace access
                  </button>
                </form>
                {data.grants.map((g) => (
                  <div className="ds-row" key={g.host_id}>
                    <b>{g.email}</b>
                    <span>{g.scopes.map((s) => collections[s]).join(", ")}</span>
                    <span>
                      {g.revoked_at
                        ? "Revoked"
                        : available.includes(g)
                          ? "Expires " + date(g.expires_at)
                          : "Expired"}
                    </span>
                    {available.includes(g) && (
                      <button
                        disabled={busy}
                        onClick={() => void action({ action: "revoke", accountId: g.host_id })}
                      >
                        Revoke access
                      </button>
                    )}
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
                <div className="ds-heading">
                  <h1>
                    {
                      {
                        Library: "Template library",
                        Originals: "Original collection",
                        Review: "In review",
                        Archived: "Archived designs",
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
                        <button onClick={() => navigate("Originals")}>Browse original collection →</button>
                      </div>
                    )}
                    <div className="ds-grid">
                      {projects.map((p) => (
                        <article key={p.id}>
                          <button
                            aria-label={"Open " + p.draft.name}
                            className="ds-thumb"
                            onClick={() =>
                              p.stage === "review" || innerWidth < 1024
                                ? setReviewId(p.id)
                                : setSelected(p.id)
                            }
                          >
                            <Proof draft={p.draft} />
                          </button>
                          <div className="ds-inline">
                            <span className="ds-badge">{p.archived ? "Archived" : status[p.stage]}</span>
                            {p.live_id && p.stage !== "published" ? "Earlier edition live" : ""}
                          </div>
                          <h3>{p.draft.name}</h3>
                          <p>
                            {collections[p.kind]} · {p.draft.category}
                          </p>
                          <div className="ds-inline">
                            <button onClick={() => setReviewId(p.id)}>
                              {p.stage === "review" ? "Review" : "Manage"}
                            </button>
                            {p.stage !== "review" && <button onClick={() => setSelected(p.id)}>Edit</button>}
                            <button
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
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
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
