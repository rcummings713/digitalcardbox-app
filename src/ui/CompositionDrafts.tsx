import { textLimits } from "../modules/limits";
import { cachedEdition } from "./EditionArt";
import { useEffect, useRef, useState } from "react";
import { templates } from "../modules/media/catalog";
import { validateDesign, type DesignDocument } from "../modules/design/contracts";
import { DesignCanvas, designArtworkUrl } from "./DesignEditor";
import { ApiError, request } from "./api";
import { useStore } from "./state";

type Draft = { id: string; scope: string; design: DesignDocument; savedAt: number; name?: string };
type Pending = { id: string; design: DesignDocument; name?: string };
const route = "/api/host/composition-drafts";
const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function readLocal(key: string, scope: string): Draft[] {
  try {
    const rows = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(rows) ? rows.flatMap(row => {
      try {
        if (row.scope !== scope || typeof row.id !== "string" || !Number.isFinite(row.savedAt)) return [];
        return [{ ...row, design: validateDesign(row.design, scope === "card" || scope.startsWith("guest-") ? "card" : "invitation") }];
      } catch { return []; }
    }) : [];
  } catch { return []; }
}

export function useCompositionDrafts(scope: string, enabled = true, initialId?: string) {
  const { account, configuration, mode, ready } = useStore();
  const remote = enabled && mode === "server" && !!account &&
    configuration.compositionDrafts !== false && !scope.startsWith("guest-");
  const local = enabled && (scope.startsWith("guest-") || (ready && (!account || mode === "review")));
  const key = "dcb-composition-drafts:" + scope;
  const [records, setRecords] = useState<Draft[]>([]);
  const [status, setStatus] = useState("");
  const [conflict, setConflict] = useState<string>();
  const [problem, setProblem] = useState("");
  const [removed, setRemoved] = useState<Draft>();
  const conflicts = useRef(new Set<string>());
  const versions = useRef(new Map<string, number>());
  const pending = useRef(new Map<string, Pending>());
  const running = useRef(false);
  const csrf = useRef("");
  const remoteFailed = useRef(false);
  const generation = useRef(0);
  const activeId = useRef<string>(history.state?.draftId || initialId || crypto.randomUUID());
  const currentDesigns = useRef(new Map<string, DesignDocument>());
  const dirty = useRef(new Set<string>());

  function patch(saved: Draft) {
    setRecords(rows => [saved, ...rows.filter(row => row.id !== saved.id)]);
    if (activeId.current === saved.id && !dirty.current.has(saved.id)) setStatus("Saved · " + time.format(saved.savedAt));
  }

  async function flush() {
    if (!csrf.current || running.current) return;
    running.current = true;
    const turn = generation.current;
    try {
      while (pending.current.size && turn === generation.current) {
        const item = pending.current.values().next().value!;
        pending.current.delete(item.id);
        try {
          const value = await request<{ draft: Draft }>(route + "/" + item.id, {
            method: "POST", keepalive: true,
            body: JSON.stringify({ scope, design: item.design, name: item.name, previousSave: versions.current.get(item.id) }),
          }, csrf.current);
          if (turn !== generation.current) return;
          versions.current.set(item.id, value.draft.savedAt);
          if (currentDesigns.current.get(item.id) === item.design) dirty.current.delete(item.id);
          patch(value.draft);
        } catch (error) {
          if (turn !== generation.current) return;
          if (error instanceof ApiError && error.status === 409) {
            pending.current.delete(item.id);
            conflicts.current.add(item.id);
            if (activeId.current === item.id) { setConflict(item.id); setStatus(""); }
            else setProblem("That draft changed in another tab. Open it again before making changes.");
          } else if (activeId.current === item.id) setStatus("Draft is open in this tab");
          else setProblem("The draft could not be saved. Try again.");
        }
      }
    } finally {
      if (turn === generation.current) running.current = false;
    }
  }

  useEffect(() => {
    const refresh = () => setRecords(readLocal(key, scope));
    if (local) {
      const initial = readLocal(key, scope);
      const restored = initial.find(row => row.id === activeId.current);
      if (restored && !versions.current.has(restored.id)) versions.current.set(restored.id, restored.savedAt);
      setRecords(initial);
      const storage = (event: StorageEvent) => { if (event.key === key) refresh(); };
      addEventListener("storage", storage);
      return () => removeEventListener("storage", storage);
    }
    if (!remote) return;
    const turn = generation.current;
    void request<{ drafts: Draft[]; csrfToken: string }>(route).then(result => {
      if (turn !== generation.current) return;
      const matching = result.drafts.filter(row => row.scope === scope);
      versions.current = new Map(matching.map(row => [row.id, row.savedAt]));
      setRecords(matching);
      csrf.current = result.csrfToken;
      remoteFailed.current = false;
      void flush();
    }).catch(() => {
      if (turn === generation.current) {
        remoteFailed.current = true;
        if (pending.current.size) setStatus("Draft is open in this tab");
      }
    });
    return () => {
      generation.current++;
      csrf.current = "";
      running.current = false;
      pending.current.clear();
      versions.current.clear();
    };
  }, [local, remote, key, account?.id]);

  function activate(design: DesignDocument, id: string = crypto.randomUUID()) {
    activeId.current = id;
    setConflict(conflicts.current.has(id) ? id : undefined);
    currentDesigns.current.set(id, design);
    const savedAt = records.find(row => row.id === id)?.savedAt;
    if (local && savedAt && !conflicts.current.has(id)) versions.current.set(id, savedAt);
    setStatus(dirty.current.has(id) ? "Draft is open in this tab" : savedAt ? "Saved · " + time.format(savedAt) : "");
    return id;
  }

  function saveRecord(item: Pending) {
    if (conflicts.current.has(item.id)) {
      if (activeId.current === item.id) { setConflict(item.id); setStatus(""); }
      else setProblem("That draft changed in another tab. Open it again before making changes.");
      return;
    }
    if (remote) {
      if (activeId.current === item.id) setStatus(remoteFailed.current ? "Draft is open in this tab" : "Saving…");
      const waiting = pending.current.get(item.id);
      pending.current.set(item.id, { ...item, name: item.name ?? waiting?.name });
      void flush();
      return;
    }
    if (!local) {
      if (enabled && account) setStatus("Draft is open in this tab");
      return;
    }
    try {
      const existing = readLocal(key, scope);
      const previous = existing.find(row => row.id === item.id);
      if (previous?.savedAt !== versions.current.get(item.id)) {
        conflicts.current.add(item.id);
        if (activeId.current === item.id) { setConflict(item.id); setStatus(""); }
        else setProblem("That draft changed in another tab. Open it again before making changes.");
        return;
      }
      const saved = {
        ...item, scope,
        name: item.name ?? previous?.name,
        design: validateDesign(item.design, item.design.kind),
        savedAt: Math.max(Date.now(), (previous?.savedAt ?? 0) + 1),
      };
      localStorage.setItem(key, JSON.stringify([saved, ...existing.filter(row => row.id !== item.id)]));
      versions.current.set(item.id, saved.savedAt);
      if (currentDesigns.current.get(item.id) === item.design) dirty.current.delete(item.id);
      patch(saved);
    } catch {
      if (activeId.current === item.id) setStatus("Draft is open in this tab");
      else setProblem("The draft could not be saved. Try again.");
    }
  }

  function save(design: DesignDocument) {
    const id = activeId.current;
    // Associate the edit with this entry before a server save can outlast navigation.
    if (local || remote) {
      const url = new URL(location.href);
      const key = design.edition || design.template;
      const changedTemplate = url.searchParams.has("template") && url.searchParams.get("template") !== key;
      if (changedTemplate) url.searchParams.set("template", key);
      if (changedTemplate || history.state?.draftId !== id)
        history.replaceState({ ...history.state, draftId: id }, "", url);
    }
    dirty.current.add(id);
    currentDesigns.current.set(id, design);
    saveRecord({ id, design });
  }

  function rename(row: Draft, name: string) {
    setProblem("");
    if (local && !versions.current.has(row.id)) versions.current.set(row.id, row.savedAt);
    saveRecord({ id: row.id, design: currentDesigns.current.get(row.id) ?? row.design, name });
  }

  async function remove(id = activeId.current, expected?: Draft) {
    if (local) {
      const existing = readLocal(key, scope);
      if (expected && existing.find(row => row.id === id)?.savedAt !== expected.savedAt)
        throw new Error("This draft changed in another tab. Refresh the drafts before deleting.");
      localStorage.setItem(key, JSON.stringify(existing.filter(row => row.id !== id)));
    }
    if (remote) {
      pending.current.delete(id);
      await request(route + "/" + id, {
        method: "DELETE",
        headers: expected ? { "If-Match": String(expected.savedAt) } : undefined,
      }, csrf.current);
    }
    versions.current.delete(id);
    conflicts.current.delete(id);
    currentDesigns.current.delete(id);
    dirty.current.delete(id);
    setRecords(rows => rows.filter(row => row.id !== id));
    if (activeId.current === id) setStatus("");
  }

  async function deleteDraft(row: Draft) {
    setProblem("");
    try {
      await remove(row.id, row);
      setRemoved(row);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Could not delete the draft.");
    }
  }

  function undoDelete() {
    if (!removed) return;
    saveRecord({ id: crypto.randomUUID(), design: removed.design, name: removed.name });
    setRemoved(undefined);
  }

  async function resolveConflict(onResume: (design: DesignDocument, id: string) => void, keepMine: boolean) {
    if (!conflict) return;
    setProblem("");
    try {
      if (keepMine) {
        const design = currentDesigns.current.get(conflict);
        if (!design) return;
        const id = crypto.randomUUID();
        onResume(design, id);
        saveRecord({ id, design, name: records.find(row => row.id === conflict)?.name });
        try {
          const latest = remote ? (await request<{ drafts: Draft[] }>(route)).drafts : readLocal(key, scope);
          const original = latest.find(row => row.id === conflict && row.scope === scope);
          if (original) patch(original);
          else setRecords(rows => rows.filter(row => row.id !== conflict));
        } catch { /* A later gallery load can refresh the original. */ }
        return;
      }
      const latest = remote
        ? (await request<{ drafts: Draft[] }>(route)).drafts.find(row => row.id === conflict && row.scope === scope)
        : readLocal(key, scope).find(row => row.id === conflict);
      if (!latest) {
        setProblem("The other tab deleted this draft. You can keep your work as a new draft.");
        return;
      }
      conflicts.current.delete(latest.id);
      dirty.current.delete(latest.id);
      versions.current.set(latest.id, latest.savedAt);
      onResume(latest.design, latest.id);
      patch(latest);
    } catch {
      setProblem("Could not load the newer draft. Your edits are still open in this tab.");
    }
  }

  function restore(id: string) {
    return currentDesigns.current.get(id) ?? records.find(row => row.id === id)?.design;
  }

  return {
    records: records.filter(row => row.scope === scope), status, activate, save, remove, restore,
    rename, deleteDraft, undoDelete, removed, problem, conflict, resolveConflict,
    unsaved: dirty.current.has(activeId.current),
  };
}

type DraftLibrary = ReturnType<typeof useCompositionDrafts>;

function friendlyDate(savedAt: number) {
  const saved = new Date(savedAt);
  if (saved.toDateString() === new Date().toDateString()) return "Today, " + time.format(savedAt);
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(saved);
}

export function DraftConflict({ library, onResume }: {
  library: DraftLibrary;
  onResume: (design: DesignDocument, id: string) => void;
}) {
  if (!library.conflict) return null;
  return <aside className="draft-conflict" aria-label="Draft changed">
    <p role="alert">{library.problem || "This draft changed in another tab. Your edits here haven’t been saved."}</p>
    <button type="button" className="secondary" onClick={() => void library.resolveConflict(onResume, false)}>Load the newer version</button>
    <button type="button" className="primary" onClick={() => void library.resolveConflict(onResume, true)}>Keep mine as a new draft</button>
  </aside>;
}

export function DraftsRow({ library, onResume }: {
  library: DraftLibrary;
  onResume: (draft: Draft) => void;
}) {
  const [renaming, setRenaming] = useState<string>();
  const [name, setName] = useState("");
  const [expanded, setExpanded] = useState(false);
  if (!library.records.length && !library.removed && !library.problem) return null;
  return <section className="composition-drafts" aria-label="Drafts">
    <div className="drafts-heading">
      <h2>Drafts</h2>
      {library.records.length > 1 && <button type="button" className="text-link"
        aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Show less" : "See all"}</button>}
    </div>
    {library.problem && <p role="alert">{library.problem}</p>}
    {library.removed && <div className="draft-undo"><span role="status">Draft deleted.</span>
      <button type="button" className="secondary" onClick={library.undoDelete}>Undo</button>
    </div>}
    <ul tabIndex={0} aria-label="Saved drafts" data-expanded={expanded}>{library.records.map(row => {
      const template = row.design.edition ? cachedEdition(row.design.edition)?.name || row.design.occasion
        : templates.find(item => item.id === row.design.template)?.name || "Card";
      const firstWords = row.design.blocks.find(block => ["cover-greeting", "title", "heading"].includes(block.id) && block.text.trim())
        ?.text.trim().split(/\s+/).slice(0, 7).join(" ");
      const label = row.name || firstWords || template;
      return <li key={row.id}>
        <button type="button" className="draft-thumbnail" data-gallery-anchor={row.id} aria-label={row.design.kind === "card" ? "Resume saved card" : "Resume saved design"}
          aria-describedby={"draft-caption-" + row.id} onClick={() => onResume(row)}>
          <span className="draft-picture" aria-hidden="true" inert>
          <DesignCanvas value={row.design} still face={row.design.kind === "card" ? "front" : undefined}
            artUrl={designArtworkUrl(row.design, row.scope.startsWith("guest-") ? row.scope.slice(6) : undefined)}
            fallbackArtUrl={designArtworkUrl(row.design)} />
          </span>
        </button>
        <div className="draft-caption" id={"draft-caption-" + row.id}>
          <strong title={label}>{label}</strong>
          {label !== template && <small>{template}</small>}
          <time dateTime={new Date(row.savedAt).toISOString()}>{friendlyDate(row.savedAt)}</time>
        </div>
        {renaming === row.id ? <div className="draft-rename">
          <label>Draft name<input value={name} maxLength={textLimits.designName} onChange={event => setName(event.target.value)} /></label>
          <button type="button" className="secondary" onClick={() => {library.rename(row, name.trim()); setRenaming(undefined);}}>Save name</button>
          <button type="button" className="text-link" onClick={() => setRenaming(undefined)}>Cancel</button>
        </div> : <details className="draft-actions">
          <summary className="secondary" aria-label={"More options for " + label}>⋯</summary>
          <div>
          <button type="button" className="text-link" aria-label={"Rename " + label} onClick={() => {setRenaming(row.id); setName(row.name || "");}}>Rename</button>
          <button type="button" className="text-link" aria-label={"Delete " + label} onClick={() => void library.deleteDraft(row)}>Delete</button>
          </div>
        </details>}
      </li>;
    })}</ul>
  </section>;
}

export function NewCardDialog({ onKeep, onStart }: { onKeep: () => void; onStart: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="new-card-dialog" aria-label="Start a new card?" onCancel={event => { event.preventDefault(); onKeep(); }}>
    <h2>Start a new card?</h2>
    <p>Some edits to your current card haven’t been saved.</p>
    <div className="actions">
      <button type="button" className="secondary" autoFocus onClick={onKeep}>Keep editing</button>
      <button type="button" className="primary" onClick={onStart}>Start a new card</button>
    </div>
  </dialog>;
}
