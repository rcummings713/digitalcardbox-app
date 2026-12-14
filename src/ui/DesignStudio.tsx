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
import { go, Link } from "./shared";
import type { Occasion } from "./model";

export function DesignStudio({
  kind,
  event,
  variant,
}: {
  kind: DesignKind;
  event?: Occasion;
  variant?: DesignVariant;
}) {
  const { actions, busy, account, notify } = useStore();
  const [selectedVariant, setVariant] = useState(variant);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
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
    if (event) return;
    try {
      writeDesignDraft(value);
    } catch {
      setError("Keep this tab open to keep editing.");
    }
  }, [value, event]);
  async function save() {
    if (!event) return;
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
      {!editing ? (
        <TemplateGallery
          value={value}
          onChoose={(next) => {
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
                        "studio-rosewater-v1",
                        next,
                      ),
                  );
                }
              : undefined
          }
        />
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
            <button
              className="primary"
              disabled={busy}
              onClick={() => void save()}
            >
              Save design
            </button>
          ) : kind === "card" ? (
            <Link className="primary" to="/send?from=studio">
              Continue to delivery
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
