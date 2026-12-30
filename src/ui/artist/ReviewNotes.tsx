import { useEffect, useState } from "react";
import { reviewFileCount, reviewFileLimit, reviewFileTypes, type ReviewNote } from "../../modules/design/review";
import { request } from "../api";

type ReviewUpload = { name: string; encoded: string };
type ReviewFeedback = { feedback: string; attachments: ReviewUpload[] };

export function ReviewNotes({ id, revision, compact = false }: { id: string; revision: number; compact?: boolean }) {
  const [notes, setNotes] = useState<ReviewNote[]>();
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    void request<ReviewNote[]>("/api/admin/studio/review/" + id).then(result => {
      if (current) { setNotes(result); setError(""); }
    }).catch(error => {
      if (current) setError(error.message);
    });
    return () => { current = false; };
  }, [id, revision]);
  if (compact && !notes?.length && !error) return null;
  return <details className="ds-review-notes" open={compact ? undefined : true}>
    <summary>Review comments{notes?.length ? ` (${notes.length})` : ""}</summary>
    <div className="ds-note-list">
      {error ? <p role="alert">{error}</p> : !notes ? <p role="status">Loading comments…</p> :
        !notes.length ? <p>No review comments yet.</p> : <ol>{notes.map(note => <li key={note.id}>
          <strong>{note.kind === "changes" ? "Changes requested" : "Comment"}</strong>
          <div>{note.author} · Revision {note.revision} · <time dateTime={note.at}>{new Date(note.at).toLocaleString()}</time></div>
          <p>{note.text}</p>
          {note.files.length > 0 && <ul>{note.files.map(file => <li key={file.id}>
            <a href={"/api/admin/studio/review-file/" + file.id} download>{file.name}</a> ({Math.ceil(file.size / 1000)} KB)
          </li>)}</ul>}
        </li>)}</ol>}
    </div>
  </details>;
}

function encode(file: File): Promise<ReviewUpload> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, encoded: String(reader.result).split(",", 2)[1] });
    reader.onerror = () => reject(new Error(`Could not read ${file.name}. Select the document again.`));
    reader.readAsDataURL(file);
  });
}

export function ReviewForm({ disabled, save }: {
  disabled: boolean;
  save: (action: "comment" | "changes", input: ReviewFeedback) => Promise<boolean>;
}) {
  const [feedback, setFeedback] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  async function submit(action: "comment" | "changes") {
    setWorking(true);
    setError("");
    try {
      const attachments = await Promise.all(files.map(encode));
      if (await save(action, { feedback, attachments })) {
        setFeedback("");
        setFiles([]);
      }
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setWorking(false);
    }
  }
  return <fieldset className="ds-review-form" disabled={disabled || working}>
    <legend>Add review feedback</legend>
    <label>Review comment
      <textarea value={feedback} onChange={event => setFeedback(event.target.value)} maxLength={1000} />
    </label>
    <label>Attach documents
      <input type="file" multiple accept={reviewFileTypes.map(type => "." + type).join(",")}
        aria-describedby="ds-review-file-help" onChange={event => {
          const next = [...files, ...Array.from(event.target.files ?? [])];
          event.target.value = "";
          if (next.length > reviewFileCount || next.some(file => !file.size || file.size > reviewFileLimit ||
            !reviewFileTypes.includes(file.name.split(".").at(-1)?.toLowerCase() ?? ""))) {
            setError("Choose up to three PDF, Word (.docx) or text documents, each up to 450 KB.");
            return;
          }
          setError("");
          setFiles(next);
        }} />
    </label>
    <p id="ds-review-file-help">Up to 3 PDF, Word (.docx) or text documents, 450 KB each.</p>
    {files.length > 0 && <ul>{files.map((file, index) => <li key={index}>
      {file.name} <button type="button" aria-label={`Remove ${file.name}`} onClick={() => {
        setFiles(files.filter((_, position) => position !== index));
        setError("");
      }}>Remove</button>
    </li>)}</ul>}
    {error && <p role="alert">{error}</p>}
    <div className="ds-inline">
      <button type="button" disabled={!feedback.trim()} onClick={() => void submit("comment")}>Post comment</button>
      <button type="button" disabled={!feedback.trim()} onClick={() => void submit("changes")}>Request changes</button>
    </div>
  </fieldset>;
}
