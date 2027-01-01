import { useState, useRef } from "react";
import { foldCard } from "../modules/design/folded-card";
import { designFromTemplateAddress, useTemplateStep } from "./useTemplateStep";
import { createDesign, type DesignDocument } from "../modules/design/contracts";
import { TemplateGallery } from "./TemplateGallery";
import {
  DraftConflict,
  DraftsRow,
  useCompositionDrafts,
} from "./CompositionDrafts";
import {
  DesignEditor,
  designArtworkUrl,
  readDesignDraft,
} from "./DesignEditor";
import { writeDesignDraft } from "../modules/design/drafts";
import { type Line, type Store, lineUrl } from "./useCart";
import { CartCount } from "./CartCount";
import { go, Link } from "./shared";
import type { DeliveryPreview } from "./StudioStart";

export function CartDesign({
  store,
  line,
  initialDelivery,
}: {
  store: Store;
  line?: Line;
  initialDelivery?: DeliveryPreview;
}) {
  const { session, cart, busy, call, run } = store;
  const transferred =
    new URLSearchParams(location.search).get("from") === "studio";
  const { editing, open, gallery } = useTemplateStep(transferred || !!line);
  const [value, set] = useState<DesignDocument>(() =>
    foldCard(
      line?.design ||
        (transferred
          ? readDesignDraft("card")
          : designFromTemplateAddress("card", "Birthday")) ||
        readDesignDraft("card") ||
        createDesign("card", "Birthday", "blank"),
    ),
  );
  const [details] = useState(initialDelivery);
  const key = useRef(crypto.randomUUID());
  const drafts = useCompositionDrafts("card", !line, history.state?.draftId);
  function choose(d: DesignDocument, id?: string) {
    if (!id && !line && !cart.prepaid && !cart.lines.length) {
      go("/cart/select", { selection: d });
      return;
    }
    const v = foldCard(d);
    set(v);
    open(v.edition || v.template, drafts.activate(v, id));
  }
  async function save() {
    const design = { ...value, premiumEdition: "gilded" };
    const saved = line
      ? await call<Line>(
          "/lines/" + line.id,
          { revision: line.revision, design },
          "PATCH",
        )
      : await call<Line>("/lines", { requestKey: key.current, design });
    if (details?.phone && !line) {
      const res = await call<{ rejected: { message: string }[] }>(
        "/lines/" + saved.id + "/recipients",
        {
          requestKey: key.current,
          recipients: [
            {
              phone: details.phone,
              name: value.envelope?.to || "",
              channel: "sms",
              source: "typed",
            },
          ],
        },
      );
      if (res.rejected.length) store.setError(res.rejected[0].message);
    }
    go(lineUrl(saved.id), {
      giftAmount: details?.amount,
      service: details?.service,
    });
  }
  return (
    <div
      className={editing || line ? "direct-page is-composing" : "direct-page"}
    >
      {editing || line ? (
        <>
          <h1 className="composer-step">Personalize your card</h1>
          <DraftConflict library={drafts} onResume={choose} />
          <DesignEditor
            value={value}
            onTemplates={line ? () => go(lineUrl(line.id)) : gallery}
            draftStatus={drafts.status}
            onChange={(next) => {
              set(next);
              if (!line) {
                drafts.save(next);
                writeDesignDraft(next);
              }
            }}
            artUrl={designArtworkUrl(value)}
            allowGif={false}
            nextAction={
              <>
                <CartCount route={location.pathname} />
                <button
                  type="button"
                  className="primary"
                  disabled={busy || !session.configuration.available}
                  onClick={() => void run(save)}
                >
                  <span className="studio-action-label">Continue</span>
                </button>
              </>
            }
          />
        </>
      ) : (
        <>
          <h1>Send a Digital Card</h1>
          {cart.prepaid ? (
            <p>Choose a design for your purchased cards.</p>
          ) : (
            <p>
              Send a card to one person or many.{" "}
              {"$" + (cart.unitMinor / 100).toFixed(2)} per person. No account
              needed.
            </p>
          )}
          {!cart.prepaid && (
            <Link className="secondary" to="/cart/assign">
              Different card for each person
            </Link>
          )}
          <Link className="text-link" to="/cart">
            View cart
          </Link>
          <section className="direct-panel">
            <DraftsRow
              library={drafts}
              onResume={(r) => choose(r.design, r.id)}
            />
            <TemplateGallery
              shopping={!cart.prepaid && !cart.lines.length}
              value={value}
              onChoose={choose}
            />
          </section>
        </>
      )}
    </div>
  );
}
