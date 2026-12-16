import { useEffect, useRef, useState } from "react";
import { templates } from "../modules/media/catalog";
import { validateDesign, type DesignDocument } from "../modules/design/contracts";
import { request } from "./api";
import { useStore } from "./state";

type Draft = { id: string; scope: string; design: DesignDocument; savedAt: number };
type Pending = { id: string; design: DesignDocument };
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

export function useCompositionDrafts(scope: string, enabled = true) {
  const { account, mode, ready } = useStore();
  const remote = enabled && mode === "server" && !!account && !scope.startsWith("guest-");
  const local = enabled && (scope.startsWith("guest-") || (ready && (!account || mode === "review")));
  const key = "dcb-composition-drafts:" + scope;
  const [records, setRecords] = useState<Draft[]>([]);
  const [status, setStatus] = useState("");
  const versions = useRef(new Map<string, number>());
  const pending = useRef(new Map<string, Pending>());
  const running = useRef(false);
  const csrf = useRef("");
  const remoteFailed = useRef(false);
  const generation = useRef(0);
  const activeId = useRef<string>(history.state?.draftId || crypto.randomUUID());
  const currentDesigns = useRef(new Map<string, DesignDocument>());

  function patch(saved: Draft) {
    setRecords(rows => [saved, ...rows.filter(row => row.id !== saved.id)]);
    if (activeId.current === saved.id) setStatus("Saved · " + time.format(saved.savedAt));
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
            body: JSON.stringify({ scope, design: item.design, previousSave: versions.current.get(item.id) }),
          }, csrf.current);
          if (turn !== generation.current) return;
          versions.current.set(item.id, value.draft.savedAt);
          patch(value.draft);
        } catch {
          if (turn === generation.current && activeId.current === item.id)
            setStatus("Draft is open in this tab");
        }
      }
    } finally {
      if (turn === generation.current) running.current = false;
    }
  }

  useEffect(() => {
    const refresh = () => setRecords(readLocal(key, scope));
    if (local) {
      refresh();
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
    currentDesigns.current.set(id, design);
    const savedAt = records.find(row => row.id === id)?.savedAt;
    setStatus(savedAt ? "Saved · " + time.format(savedAt) : "");
    return id;
  }

  function save(design: DesignDocument) {
    const id = activeId.current;
    currentDesigns.current.set(id, design);
    if (remote) {
      setStatus(remoteFailed.current ? "Draft is open in this tab" : "Saving…");
      pending.current.set(id, { id, design });
      void flush();
      return;
    }
    if (!local) return;
    try {
      const saved = { id, scope, design: validateDesign(design, design.kind), savedAt: Date.now() };
      const existing = readLocal(key, scope);
      localStorage.setItem(key, JSON.stringify([saved, ...existing.filter(row => row.id !== id)]));
      patch(saved);
    } catch { setStatus("Draft is open in this tab"); }
  }

  async function remove(id = activeId.current) {
    currentDesigns.current.delete(id);
    if (local) {
      try { localStorage.setItem(key, JSON.stringify(readLocal(key, scope).filter(row => row.id !== id))); } catch {}
    }
    if (remote) {
      pending.current.delete(id);
      await request(route + "/" + id, { method: "DELETE" }, csrf.current);
    }
    setRecords(rows => rows.filter(row => row.id !== id));
    if (activeId.current === id) setStatus("");
  }

  function restore(id: string) {
    return currentDesigns.current.get(id) ?? records.find(row => row.id === id)?.design;
  }

  return { records: records.filter(row => row.scope === scope), status, activate, save, remove, restore };
}

export function DraftsRow({ rows, onResume }: {
  rows: Draft[];
  onResume: (draft: Draft) => void;
}) {
  if (!rows.length) return null;
  return <section className="composition-drafts" aria-label="Drafts">
    <h2>Drafts</h2>
    <ul>{rows.map(row => <li key={row.id}>
      <strong>{templates.find(template => template.id === row.design.template)?.name || "Card"}</strong>
      <time dateTime={new Date(row.savedAt).toISOString()}>{new Date(row.savedAt).toLocaleDateString()} · {time.format(row.savedAt)}</time>
      <button type="button" className="secondary" onClick={() => onResume(row)}>Resume saved {row.design.kind === "card" ? "card" : "design"}</button>
    </li>)}</ul>
  </section>;
}

export function NewCardDialog({ onKeep, onStart }: { onKeep: () => void; onStart: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="new-card-dialog" aria-label="Start a new card?" onCancel={event => { event.preventDefault(); onKeep(); }}>
    <h2>Start a new card?</h2>
    <p>Your current card will stay in Drafts.</p>
    <div className="actions">
      <button type="button" className="secondary" autoFocus onClick={onKeep}>Keep editing</button>
      <button type="button" className="primary" onClick={onStart}>Start a new card</button>
    </div>
  </dialog>;
}
