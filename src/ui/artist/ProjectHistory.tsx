import { useEffect, useState } from "react";
import { request } from "../api";

type Contribution = { user: string; at: string };
type History = {
  images: Contribution[];
  events: (Contribution & { revision: number; action: string })[];
};
const activity: Record<string, string> = {
  create: "Created project", "bulk assign": "Bulk assignment", assign: "Changed assignment",
  comment: "Posted review comment", "review-save": "Saved reviewer edits",
  save: "Saved edits", submit: "Submitted for review", publish: "Published",
  restore: "Restored earlier version", changes: "Requested changes", archive: "Hid listing",
  unarchive: "Returned to gallery", trash: "Moved to Trash", recover: "Recovered from Trash",
  "upload artwork": "Uploaded artwork",
};

export function ProjectHistory({ id }: { id: string }) {
  const [history, setHistory] = useState<History>();
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    void request<History>("/api/admin/studio/history/" + id)
      .then(result => { if (current) setHistory(result); })
      .catch(e => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [id]);
  return <details className="ds-contributions">
    <summary>Template history</summary>
    {error ? <p role="alert">{error}</p> : !history ? <p role="status">Loading history…</p> : <>
      {history.images.length > 0 && <>
        <h3>Artwork in this draft</h3>
        {history.images.map((image, i) => <p key={i}>Image {i+1} uploaded by <b>{image.user}</b>
          <time dateTime={image.at}>{new Date(image.at).toLocaleString()}</time></p>)}
      </>}
      <h3>Changes</h3>
      <ol>{history.events.map((event, i) => <li key={i}>
        <b>{activity[event.action] || event.action}</b> · r{event.revision}
        <div>{event.user}</div>
        <time dateTime={event.at}>{new Date(event.at).toLocaleString()}</time>
      </li>)}</ol>
    </>}
  </details>;
}
