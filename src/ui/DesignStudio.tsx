import {
  getStationery,
  postStationery,
  type SavedDesign,
} from "./EventStationery";
import { useEffect, useState } from "react";
import { createDesign } from "../modules/design/contracts";
import type {
  DesignDocument,
  DesignKind,
  DesignVariant,
} from "../modules/design/contracts";
import { readDesignDraft, writeDesignDraft } from "../modules/design/drafts";
import { DesignEditor, designArtworkUrl } from "./DesignEditor";
import { TemplateGallery } from "./TemplateGallery";
import { useStore } from "./state";
import { go, Heading, Link } from "./shared";
import { formatDate, type Occasion } from "./model";

export function DesignStudio({
  kind,
  event,
  variant,
}: {
  kind: DesignKind;
  event?: Occasion;
  variant?: DesignVariant;
}) {
  const { actions, busy, account, notify, mode } = useStore();
  const [selectedVariant, setVariant] = useState(variant);
  const [editing, setEditing] = useState(false);
  const [hasSavedDesign, setHasSavedDesign] = useState(() => !!readDesignDraft(kind, variant));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<SavedDesign[]>([]);
  const [draft, setDraft] = useState<SavedDesign>();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const privateDrafts = !!event && mode === "server";
  useEffect(() => {
    if (!event || !privateDrafts) return;
    let active = true;
    getStationery(event.id)
      .then((data) => {
        if (active) setSaved(data.designs);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [event?.id, privateDrafts]);
  const [value, setValue] = useState<DesignDocument>(
    () =>
      (variant ? event?.saveTheDate : event?.invitation) ||
      readDesignDraft(kind, variant) ||
      createDesign(
        kind,
        event?.type || "Wedding",
        "studio-rosewater-v1",
        variant,
      ),
  );
  useEffect(() => {
    if (event || !editing) return;
    try {
      writeDesignDraft(value);
      setHasSavedDesign(true);
    } catch {
      setError("Keep this tab open to keep editing.");
    }
  }, [value, event, editing]);
  async function save() {
    if (!event) return;
    if (privateDrafts) {
      setSaving(true);
      setError("");
      try {
        await postStationery(event.id, "", {
          ...(draft ? { id: draft.id, revision: draft.revision } : {}),
          kind: selectedVariant || "invitation",
          name:
            name.trim() ||
            (selectedVariant ? "Save the date" : "Invitation") +
              " " +
              (saved.length + 1),
          design: value,
        });
        setSaved((await getStationery(event.id)).designs);
        setEditing(false);
        setDraft(undefined);
        setName("");
        notify("Design saved. Select it in Invite & share when you’re ready.");
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setSaving(false);
      }
      return;
    }
    if (
      await actions.updateEvent(
        event.id,
        selectedVariant ? { saveTheDate: value } : { invitation: value },
      )
    ) {
      notify("Design saved.");
      go(`/workspace/events/${event.id}/share`);
    }
  }
  return (
    <div className="studio-page streamlined-studio">
      {!editing && <Heading title={kind === "card" ? "Cards for every occasion" : selectedVariant ? "Save-the-dates" : "Invitations"}>
        {!editing && <p>{kind === "card" ? "Cards are $2.99 to send." : "Free to send."}</p>}
      </Heading>}
      {!editing ? (
        <>
          {privateDrafts && (
            <section className="stationery-saved">
              <div className="section-heading">
                <h2>Saved designs</h2>
                <Link
                  className="text-link"
                  to={`/workspace/events/${event.id}/share`}
                >
                  Invite &amp; share ↗
                </Link>
              </div>
              {saved.filter(
                (item) => item.kind === (selectedVariant || "invitation"),
              ).length ? (
                <ul>
                  {saved
                    .filter(
                      (item) => item.kind === (selectedVariant || "invitation"),
                    )
                    .map((item) => (
                      <li key={item.id}>
                        <strong>{item.name}</strong>
                        <div>
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => {
                              setDraft(item);
                              setName(item.name);
                              setValue(item.design);
                              setEditing(true);
                            }}
                          >
                            Edit <span className="sr-only">{item.name}</span>
                          </button>
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => {
                              setDraft(undefined);
                              setName(item.name + " copy");
                              setValue(item.design);
                              setEditing(true);
                            }}
                          >
                            Duplicate{" "}
                            <span className="sr-only">{item.name}</span>
                          </button>
                        </div>
                      </li>
                    ))}
                </ul>
              ) : (
                <p>Choose a template below to save your first design.</p>
              )}
            </section>
          )}
          {!event && hasSavedDesign && (
            <button type="button" className="secondary" onClick={() => {
              const savedDraft = readDesignDraft(kind, selectedVariant);
              if (savedDraft) {
                setValue(savedDraft);
                setEditing(true);
              }
            }}>
              Resume saved design
            </button>
          )}
          <TemplateGallery
            eventDetails={event ? { hosts: event.hosts, date: formatDate(event.date), location: event.location } : undefined}
            value={value}
            defaultOccasion={new URLSearchParams(location.search).get("category") || ""}
            onChoose={(next) => {
              setDraft(undefined);
              setName("");
              setValue(next);
              setEditing(true);
            }}
            onVariant={
              kind === "invitation"
                ? (next) => {
                    setVariant(next);
                    setHasSavedDesign(!!readDesignDraft(kind, next));
                    setValue(
                      (next ? event?.saveTheDate : event?.invitation) ||
                        readDesignDraft(kind, next) ||
                        createDesign(
                          kind,
                          event?.type || "Wedding",
                          "studio-rosewater-v1",
                          next,
                        ),
                    );
                  }
                : undefined
            }
          />
        </>
      ) : (
        <>
          <button
            type="button"
            className="text-link"
            onClick={() => setEditing(false)}
          >
            ← Templates
          </button>
          <DesignEditor
            value={value}
            onChange={setValue}
            artUrl={designArtworkUrl(value, undefined, !!event)}
            allowGif={false}
          />
          {event ? (
            <div className="stationery-save">
              {privateDrafts && (
                <label>
                  Design name
                  <input
                    value={name}
                    maxLength={80}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      selectedVariant ? "Save the date" : "Invitation"
                    }
                  />
                </label>
              )}
              <button
                className="primary"
                disabled={busy || saving}
                onClick={() => void save()}
              >
                {saving ? "Saving…" : "Save design"}
              </button>
            </div>
          ) : kind === "card" ? (
            <Link className="primary" to="/send?from=studio">
              Continue · $2.99
            </Link>
          ) : (
            <Link
              className="primary"
              to={`${account ? "/workspace/new" : "/start"}?occasion=${encodeURIComponent(value.occasion)}&design=${selectedVariant || "invitation"}`}
            >
              Create card box
            </Link>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
