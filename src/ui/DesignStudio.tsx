import { StudioStart, type DeliveryPreview } from "./StudioStart";
import { textLimits } from "../modules/limits";
import {
  getStationery,
  postStationery,
  type SavedDesign,
} from "./EventStationery";
import { DraftConflict, DraftsRow, NewCardDialog, useCompositionDrafts } from "./CompositionDrafts";
import { useEffect, useState } from "react";
import { createDesign } from "../modules/design/contracts";
import type {
  DesignDocument,
  DesignKind,
  DesignVariant,
} from "../modules/design/contracts";
import { readDesignDraft, writeDesignDraft } from "../modules/design/drafts";
import { DesignEditor, designArtworkUrl } from "./DesignEditor";
import { designFromTemplateAddress, useTemplateStep } from "./useTemplateStep";
import { TemplateGallery } from "./TemplateGallery";
import { useStore } from "./state";
import { go, Heading, Link } from "./shared";
import { formatDate, type Occasion } from "./model";

export function DesignStudio({
  kind,
  event,
  variant,
  onContinue,
}: {
  onContinue?: (details?: DeliveryPreview) => void;
  kind: DesignKind;
  event?: Occasion;
  variant?: DesignVariant;
}) {
  const { configuration, actions, busy, account, notify, mode } = useStore();
  const [selectedVariant, setVariant] = useState(variant);
  const { editing, open, gallery, setEditing } = useTemplateStep();
  const composition = useCompositionDrafts(selectedVariant || kind, !event);
  const [delivery, setDelivery] = useState<DeliveryPreview>();
  const starter = kind === "card" && !event && !editing;
  const [selectedDraft, setSelectedDraft] = useState("");
  const [candidate, setCandidate] = useState<{ design: DesignDocument; details?: DeliveryPreview }>();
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
      (!event && designFromTemplateAddress(kind, "Wedding", variant)) ||
      readDesignDraft(kind, variant) ||
      createDesign(
        kind,
        event?.type || "Wedding",
        "blank",
        variant,
      ),
  );
  const restoredId: string | undefined = history.state?.draftId;
  useEffect(() => {
    if (event || !editing || (restoredId && selectedDraft === restoredId)) return;
    const restored = restoredId && composition.restore(restoredId);
    if (restored) {
      composition.activate(restored, restoredId);
      setSelectedDraft(restoredId || "");
      setValue(restored);
    } else {
      const template = designFromTemplateAddress(kind, "Wedding", selectedVariant);
      if (template && (template.edition || template.template) !== (value.edition || value.template)) setValue(template);
    }
  }, [editing, restoredId, selectedDraft, composition.records, event]);
  function openDesign(design: DesignDocument, id?: string, details?: DeliveryPreview) {
    setDelivery(details);
    const key = composition.activate(design, id);
    setSelectedDraft(key);
    setValue(design);
    open(design.edition || design.template, key);
    setCandidate(undefined);
  }
  function transferDesign() {
    try { writeDesignDraft(value); onContinue?.(delivery); } catch { onContinue?.(); }
  }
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
      {editing && <h1 className="sr-only">Personalize your design</h1>}
      {starter && <StudioStart onEdit={(next, details) => {
        if (composition.unsaved) setCandidate({ design: next, details });
        else openDesign(next, undefined, details);
      }} />}
      {!editing && !starter && <Heading title={kind === "card" ? "Cards for every occasion" : selectedVariant ? "Save-the-dates" : "Invitations"}>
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
          {!event && <DraftsRow library={composition} onResume={row => openDesign(row.design, row.id)} />}
          {candidate && <NewCardDialog onKeep={() => {
            setCandidate(undefined);
            open(value.edition || value.template, selectedDraft || undefined);
          }} onStart={() => openDesign(candidate.design, undefined, candidate.details)} />}
          <TemplateGallery
            showcase={starter}
            eventDetails={event ? { hosts: event.hosts, date: formatDate(event.date), location: event.location } : undefined}
            value={value}
            defaultOccasion={new URLSearchParams(location.search).get("occasion") ||
              new URLSearchParams(location.search).get("category") || ""}
            shopping={starter && configuration.bulkCart}
            onChoose={(next) => {
              if (starter && configuration.bulkCart) {
                go("/cart/select", { selection: next });
                return;
              }
              if (!event) {
                if (composition.unsaved) setCandidate({ design: next });
                else openDesign(next);
                return;
              }
              setDraft(undefined);
              setName("");
              setValue(next);
              setEditing(true);
            }}
            onVariant={
              kind === "invitation"
                ? (next) => {
                    setVariant(next);
                    setValue(
                      (next ? event?.saveTheDate : event?.invitation) ||
                        readDesignDraft(kind, next) ||
                        createDesign(
                          kind,
                          event?.type || "Wedding",
                          "blank",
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
          {!event && <DraftConflict library={composition} onResume={openDesign} />}
          <DesignEditor
            value={value}
            onTemplates={event ? () => setEditing(false) : gallery}
            draftStatus={!event ? composition.status : undefined}
            onChange={next => { setValue(next); if (!event) composition.save(next); }}
            artUrl={designArtworkUrl(value, undefined, !!event)}
            allowGif={false}
            nextAction={!event && (kind === "card" ? (
              <Link className="primary" to="/send?from=studio" state={selectedDraft ? { draftId: selectedDraft } : undefined} onClick={transferDesign}>
                <span className="studio-action-label">Continue</span>
              </Link>
            ) : (
              <Link className="primary" onClick={transferDesign}
                to={`${account ? "/workspace/new" : "/start"}?occasion=${encodeURIComponent(value.occasion)}&design=${selectedVariant || "invitation"}`}>
                <span className="studio-action-label">Create card box</span>
              </Link>
            ))}
          />
          {event && (
            <div className="stationery-save">
              {privateDrafts && (
                <label>
                  Design name
                  <input
                    value={name}
                    maxLength={textLimits.designName}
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
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
