import { coverPhotoUrl } from "../modules/events/covers";
import { textLimits } from "../modules/limits";
import { FieldLimit } from "./FieldLimit";
import { findCardConcept } from "../modules/media/card-concepts";
import { isHumorTemplate } from "../modules/media/studio-collection";
import { relationships, type Relationship } from "../modules/cards/keepsake";
import { foldCard } from "../modules/design/folded-card";
import { DraftConflict, DraftsRow, NewCardDialog, useCompositionDrafts } from "./CompositionDrafts";
import { addressedTemplate, designFromTemplateAddress, useTemplateStep } from "./useTemplateStep";
import { TemplateGallery } from "./TemplateGallery";
import { PremiumCardChoices } from "./PremiumCardChoices";
import { premiumEditions } from "../modules/cards/premium";
import type { PremiumEdition } from "../modules/cards/premium";
import { request } from "./api";
import { PurchasePanel } from "./Billing";
import {
  DesignCanvas,
  DesignEditor,
  designArtworkUrl,
  readDesignDraft,
} from "./DesignEditor";
import {
  validateDesign,
  withDesignGif,
  cardDesignWithNote,
  createDesign,
  applyTemplate,
} from "../modules/design/contracts";
import type { DesignDocument } from "../modules/design/contracts";
import { AiCardComposer } from "./AiCardComposer";
import { GifPicker } from "./GifPicker";
import { ProviderHandoff } from "./ProviderHandoff";
import { reviewDestination } from "../modules/gifts/routing";
import type { GiftHandoff } from "../modules/gifts/routing";
import type { GiftIntentInput } from "./api";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { designs, eventWindow, formatDate, reference, uid } from "./model";
import type { CardStyle, Entry, Occasion, Service } from "./model";
import { Card, Empty, Heading, Link, Notice, copy, go } from "./shared";
import { useStore } from "./state";
import { WritingAssist } from "./WritingAssist";
import type { InvitationResponse } from "./api";

interface Draft {
  id: string;
  name: string;
  note: string;
  style: CardStyle;
  artId?: string;
  design?: DesignDocument;
  compositionId?: string;
  generatedArtId?: string;
  photo?: string;
  gif?: string;
  consent: boolean;
  relationship?: Relationship;
  reference: string;
  submitted: boolean;
  premiumEdition?: PremiumEdition;
  premiumDraftId?: string;
  receiptId?: string;
  handoff?: GiftHandoff;
  giftInput?: GiftIntentInput;
}
function freshDraft(): Draft {
  return {
    id: uid(),
    name: "",
    note: "",
    style: "studio-rosewater-v1",
    consent: false,
    reference: reference(),
    submitted: false,
  };
}
function guestTemplate(design: DesignDocument, paid: boolean, sender = "") {
  return foldCard({
    ...design,
    premiumEdition: paid ? "gilded" : undefined,
    blocks: design.blocks.map(block => block.id === "message" ? { ...block, text: "" }
      : block.id === "signature" && sender && !findCardConcept(design.template) && !isHumorTemplate(design.template) ? { ...block, text: "With love,\n" + sender } : block),
  });
}
function loadDraft(token: string): Draft {
  try {
    let draft = JSON.parse(sessionStorage.getItem("dcb-draft-" + token) || "null");
    if (draft?.compositionId && !draft.submitted && !draft.premiumDraftId) {
      const library = JSON.parse(localStorage.getItem("dcb-composition-drafts:guest-" + token) || "[]");
      if (!library.some((row: { id: string }) => row.id === draft.compositionId)) return freshDraft();
    }
    if (!draft) {
      const saved = JSON.parse(localStorage.getItem("dcb-guest-composition-" + token) || "null");
      if (saved?.composition && (saved.expiresAt === undefined || saved.expiresAt > Date.now())) {
        const { name, note, style, consent, design, relationship, compositionId } = saved.composition;
        if (compositionId) {
          const library = JSON.parse(localStorage.getItem("dcb-composition-drafts:guest-" + token) || "[]");
          if (!library.some((row: { id: string }) => row.id === compositionId)) return freshDraft();
        }
        draft = { ...freshDraft(), name, note, style, compositionId, consent: consent === true, design, relationship: relationships.includes(relationship) ? relationship : undefined };
      } else if (saved) {
        localStorage.removeItem("dcb-guest-composition-" + token);
      }
    }
    if (
      draft?.id &&
      typeof draft.name === "string" &&
      typeof draft.note === "string" &&
      (designs.some((d) => d.id === draft.style) ||
        (draft.style === "ai-art" && typeof draft.artId === "string")) &&
      typeof draft.reference === "string"
    ) {
      if (draft.design) {
        try {
          draft.design = validateDesign(draft.design, "card");
        } catch {
          delete draft.design;
        }
      }
      return draft;
    }
  } catch {
    /* A new draft still works when storage is unavailable. */
  }
  return freshDraft();
}
export function GuestPage({ token, step }: { token: string; step: string }) {
  const { data, mode } = useStore();
  if (mode === "server")
    return <ConnectedGuestPage token={token} step={step} />;
  const event = data.events.find((x) => x.token === token);
  if (!event || event.status === "draft")
    return (
      <Empty title="Your invitation is not available.">
        <p>
          Check the complete link with your host. Events cannot be found by
          searching.
        </p>
        <Link to="/" className="secondary">
          Back to home
        </Link>
      </Empty>
    );
  return <GuestJourney key={token} event={event} step={step} />;
}
function ConnectedGuestPage({ token, step }: { token: string; step: string }) {
  const { actions } = useStore();
  const [invitation, setInvitation] = useState<InvitationResponse | null>(null);
  const [failure, setFailure] = useState("");
  useEffect(() => {
    let active = true;
    setInvitation(null);
    setFailure("");
    const load = () =>
      actions
        .loadInvitation(token)
        .then((value) => {
          if (active) {
            setInvitation(value);
            setFailure("");
          }
        })
        .catch((error) => {
          if (active) {
            setInvitation(null);
            setFailure(
              error.status === 404
                ? "Your invitation is not available."
                : error.message,
            );
          }
        });
    void load();
    const timer = setInterval(load, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [token]);
  if (failure)
    return (
      <Empty title="Your invitation is not available.">
        {failure !== "Your invitation is not available." && <p>{failure}</p>}
        <p>
          Check the complete link with your host. Events cannot be found by
          searching.
        </p>
        <Link to="/" className="secondary">
          Back to home
        </Link>
      </Empty>
    );
  if (!invitation)
    return (
      <div className="empty" role="status">
        <h1>Opening your invitation…</h1>
      </div>
    );
  return (
    <GuestJourney
      key={token}
      event={invitation.event}
      step={step}
      authoritativeWindow={invitation.window}
    />
  );
}
function GuestJourney({
  event,
  step,
  authoritativeWindow,
}: {
  event: Occasion;
  step: string;
  authoritativeWindow?: string;
}) {
  const { data, setData, actions, notify, mode, busy, configuration } =
    useStore();
  const paidCollection = mode === "server" && configuration.billing.prices["premium-card"] <= 299;
  const cardPrice = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
    .format((paidCollection ? configuration.billing.prices["premium-card"] : 299) / 100);
  const [draft, setDraft] = useState<Draft>(() => {
    const saved = loadDraft(event.token);
    if (step !== "card" || !addressedTemplate() || saved.submitted || saved.premiumDraftId ||
        (saved.design?.edition || saved.design?.template) === addressedTemplate()) return saved;
    const template = designFromTemplateAddress("card", event.type, undefined, true);
    if (!template) return { ...saved, design: undefined };
    return { ...freshDraft(), name: saved.name, relationship: saved.relationship,
      design: guestTemplate(template, paidCollection, saved.name), style: template.template };
  });
  const { editing, open, gallery } = useTemplateStep(!!draft.design);
  const compositions = useCompositionDrafts("guest-" + event.token, true, draft.compositionId);
  const [selectedDraft, setSelectedDraft] = useState(draft.compositionId || "");
  const [candidate, setCandidate] = useState<DesignDocument>();
  const restoredId: string | undefined = history.state?.draftId;
  useEffect(() => {
    if (step !== "card" || !editing || (restoredId && selectedDraft === restoredId) || draft.submitted || draft.premiumDraftId) return;
    const restored = restoredId && compositions.restore(restoredId);
    const addressed = designFromTemplateAddress("card", event.type, undefined, true);
    if (!restored && (!addressed || (addressed.edition || addressed.template) === (draft.design?.edition || draft.design?.template))) return;
    const design = restored || guestTemplate(addressed!, paidCollection, draft.name);
    if (restoredId) {
      compositions.activate(design, restoredId);
      setSelectedDraft(restoredId);
    }
    setDraft(current => ({
      ...current, compositionId: restored ? restoredId : undefined, design, style: design.template,
      note: design.blocks.find(block => block.id === "message")?.text || "",
    }));
  }, [editing, restoredId, selectedDraft, compositions.records, step]);

  const [error, setError] = useState("");
  const [premium, setPremium] = useState(false);
  const [preparing, setPreparing] = useState(false);
  useEffect(() => {
    let active = true;
    const id = draft.premiumDraftId || draft.receiptId;
    if (mode === "server" && id)
      void request<{ active: boolean }>(
        `/api/invitations/${event.token}/billing/access/${id}`,
      )
        .then((r) => {
          if (active) setPremium(r.active);
        })
        .catch(() => {
          if (active) setPremium(false);
        });
    return () => {
      active = false;
    };
  }, [draft.premiumDraftId, draft.receiptId, mode, event.token]);
  const [gifOpen, setGifOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [invitationPlaying, setInvitationPlaying] = useState(false);
  const guestDesign =
    step === "save-the-date" ? event.saveTheDate : event.invitation;
  const [suggestions, setSuggestions] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [designCategory, setDesignCategory] = useState("All designs");
  const base = "/g/" + event.token;
  const state = authoritativeWindow || eventWindow(event);
  const canContribute = state === "open";
  const canGift =
    (state === "open" || state === "gift-only") && data.flags.gifts;
  const services = canGift
    ? event.destinations.filter((x) => x.enabled && x.confirmed)
    : [];
  const [service, setService] = useState<Service>(
    () => draft.handoff?.service || "Venmo",
  );
  const selected = services.find((x) => x.service === service) || services[0];
  const [ack, setAck] = useState(false);
  const [alias, setAlias] = useState(draft.giftInput?.alias || "");
  const [amount, setAmount] = useState(draft.giftInput?.amount || "");
  const [giftSaved, setGiftSaved] = useState(false);
  const [draftStorageError, setDraftStorageError] = useState(false);
  const previousVersion = useRef("");
  const gifToggle = useRef<HTMLButtonElement>(null);
  const reduced =
    data.profile.reducedMotion ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    try {
      sessionStorage.setItem("dcb-draft-" + event.token, JSON.stringify(draft));
      setDraftStorageError(false);
    } catch {
      setDraftStorageError(true);
    }
  }, [draft, event.token]);
  useEffect(() => {
    const key = "dcb-guest-composition-" + event.token;
    try {
      if (!canContribute || draft.submitted || draft.premiumDraftId) {
        localStorage.removeItem(key);
        return;
      }
      if (!draft.design && !draft.note) return;
      const { name, note, design, style, consent, relationship, compositionId } = draft;
      const safeDesign = design && {
        ...design,
        artId: undefined,
        images: design.images?.filter(image => image.source !== "upload"),
      };
      if (style !== "ai-art")
        localStorage.setItem(key, JSON.stringify({
          composition: { name, note, design: safeDesign, style, consent, relationship, compositionId },
        }));
    } catch {
      // The current tab still has its private draft.
    }
  }, [draft, event.token, canContribute]);
  useEffect(() => {
    const key = selected ? selected.service + ":" + selected.version : "";
    if (previousVersion.current !== key) {
      setAck(false);
      previousVersion.current = key;
    }
  }, [selected?.service, selected?.version]);
  useEffect(() => {
    if (!guestDesign?.gif || reduced) {
      setInvitationPlaying(false);
      return;
    }
    setInvitationPlaying(true);
    const stop = setTimeout(() => setInvitationPlaying(false), 4400);
    return () => clearTimeout(stop);
  }, [guestDesign?.gif, reduced]);
  useEffect(() => {
    if (!draft.gif || reduced) {
      setPlaying(false);
      return;
    }
    setPlaying(true);
    const stop = setTimeout(() => setPlaying(false), 4400);
    return () => clearTimeout(stop);
  }, [draft.gif, reduced]);
  function update(value: Partial<Draft>) {
    setDraft((d) => {
      const next = { ...d, ...value };
      if (next.design) {
        if (Object.hasOwn(value, "gif"))
          next.design = withDesignGif(next.design, value.gif);
        next.design = {
          ...next.design,
          blocks: next.design.blocks.map((block) =>
            block.id === "message" && Object.hasOwn(value, "note")
              ? { ...block, text: next.note }
              : block.id === "signature" && Object.hasOwn(value, "name") && !findCardConcept(next.design!.template) && !isHumorTemplate(next.design!.template)
                ? { ...block, text: "With love,\n" + next.name }
                : block,
          ),
        };
        if (next.design.version === 2) next.design = foldCard(next.design);
      }
      return next;
    });
    setError("");
  }
  function openDesign(design: DesignDocument, id?: string) {
    const premiumEdition = paidCollection ? "gilded" : undefined;
    const chosen = id ? foldCard({ ...design, premiumEdition }) : guestTemplate(design, paidCollection, draft.name);
    const key = compositions.activate(chosen, id);
    setSelectedDraft(key);
    setDraft(current => ({
      ...freshDraft(),
      name: current.name,
      relationship: current.relationship,
      design: chosen,
      compositionId: id,
      style: chosen.template,
      premiumEdition,
      note: id ? chosen.blocks.find(block => block.id === "message")?.text || "" : "",
    }));
    setCandidate(undefined);
    open(chosen.edition || chosen.template, key);
  }
  async function photo(file?: File) {
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    ) {
      setError("Choose a JPG, PNG or WebP photo up to 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        if (image.width > 8000 || image.height > 8000) {
          setError("Choose a photo smaller than 8,000 pixels on each side.");
          return;
        }
        update({ photo: String(reader.result) });
      };
      image.onerror = () =>
        setError("This photo could not be opened. Choose a different image.");
      image.src = String(reader.result);
    };
    reader.onerror = () =>
      setError("Your photo could not be read. Try another file.");
    reader.readAsDataURL(file);
  }
  async function review(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!draft.name.trim() || !draft.note.trim()) {
      setError("Add your name and a few words before continuing.");
      return;
    }
    const edition = draft.premiumEdition || (paidCollection ? "gilded" : undefined);
    if (edition) {
      if (mode !== "server") {
        setError(
          "Checkout is available on the connected site.",
        );
        return;
      }
      setPreparing(true);
      try {
        const value = await request<{ entry: { id: string } }>(
          `/api/invitations/${event.token}/card-drafts`,
          {
            method: "POST",
            body: JSON.stringify({
              requestKey: draft.id,
              name: draft.name.trim(),
              note: draft.note.trim(),
              style: draft.style,
              artId: draft.style === "ai-art" ? draft.artId : null,
              gif: data.flags.gifs ? draft.gif : null,
              consent: event.includesNewCards ? true : draft.consent,
              relationship: draft.relationship,
              design: draft.design
                ? {
                    ...cardDesignWithNote(draft.design, draft.note.trim()),
                    gif: data.flags.gifs ? draft.gif : undefined,
                  }
                : null,
              premiumEdition: edition,
            }),
          },
          actions.guestCsrf(event.token),
        );
        setDraft((d) => ({ ...d, premiumDraftId: value.entry.id, premiumEdition: edition }));
      } catch (e) {
        setError((e as Error).message);
        return;
      } finally {
        setPreparing(false);
      }
    }
    setPlaying(false);
    go(base + "/review");
  }
  async function submit() {
    if (!canContribute || draft.submitted || busy) return;
    if (!draft.name.trim() || !draft.note.trim()) {
      go(base + "/card");
      return;
    }
    const entry: Entry = {
      id: draft.id,
      eventId: event.id,
      name: draft.name.trim(),
      note: draft.note.trim(),
      style: draft.style,
      artId: draft.style === "ai-art" ? draft.artId : undefined,
      design: draft.design
        ? {
            ...cardDesignWithNote(draft.design, draft.note.trim()),
            gif: data.flags.gifs ? draft.gif : undefined,
          }
        : undefined,
      photo: draft.photo,
      gif: data.flags.gifs ? draft.gif : undefined,
      consent: event.includesNewCards ? true : draft.consent,
      relationship: draft.relationship,
      hidden: false,
      createdAt: new Date().toISOString(),
    };
    if (mode === "server") {
      let receipt;
      if (paidCollection || draft.premiumEdition) {
        if (!draft.premiumDraftId || !premium) {
          setError("Complete checkout before sending your card.");
          return;
        }
        setPreparing(true);
        try {
          const result = await request<{
            entry: { id: string; createdAt: string };
          }>(
            `/api/invitations/${event.token}/card-drafts/${draft.premiumDraftId}/send`,
            { method: "POST", body: "{}" },
            actions.guestCsrf(event.token),
          );
          receipt = result.entry;
        } catch (e) {
          setError((e as Error).message);
          return;
        } finally {
          setPreparing(false);
        }
      } else receipt = await actions.submitCard(event.token, entry);
      if (!receipt) return;
      setDraft((d) => ({ ...d, submitted: true, receiptId: receipt.id }));
      if (selectedDraft) void compositions.remove(selectedDraft).catch(() => {});
      notify("Your card has been delivered to the host’s card box.");
      go(canGift && services.length ? base + "/gift" : base + "/thanks");
      return;
    }
    setData((d) =>
      d.entries.some((x) => x.id === entry.id)
        ? d
        : {
            ...d,
            entries: [entry, ...d.entries],
            gifts: d.gifts.map((x) =>
              x.reference === draft.reference ? { ...x, entryId: entry.id } : x,
            ),
          },
    );
    setDraft((d) => ({ ...d, submitted: true }));
    if (selectedDraft) void compositions.remove(selectedDraft).catch(() => {});
    notify("Your card has been added to this device’s card box.");
    go(canGift && services.length ? base + "/gift" : base + "/thanks");
  }
  async function saveGift(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canGift || !selected || !ack || busy) return;
    if (!draft.name.trim()) {
      setError("Add the name your host knows you by.");
      return;
    }
    const input: GiftIntentInput = {
      requestKey: draft.giftInput?.requestKey || uid(),
      service: selected.service,
      version: selected.version,
      name: draft.name.trim(),
      alias: alias.trim(),
      amount,
      reference: draft.reference,
      entryId: draft.submitted ? draft.receiptId || draft.id : undefined,
      acknowledged: true,
    };
    if (
      draft.giftInput &&
      [
        "service",
        "version",
        "name",
        "alias",
        "amount",
        "reference",
        "entryId",
      ].some(
        (key) =>
          input[key as keyof GiftIntentInput] !==
          draft.giftInput![key as keyof GiftIntentInput],
      )
    )
      input.requestKey = uid();
    update({ giftInput: input });
    try {
      const current = reviewDestination(
        event.destinations,
        selected.service,
        selected.version,
      );
      let handoff: GiftHandoff;
      if (mode === "server") {
        const result = await actions.prepareGift(event.token, input);
        if (!result) return;
        handoff = result.handoff;
      } else {
        const giftId =
          data.gifts.find((x) => x.reference === draft.reference)?.id || uid();
        handoff = {
          giftId,
          service: current.service,
          recipient: current.recipient,
          identifier: current.identifier,
          version: current.version,
          previewOnly: current.previewOnly !== false,
          reference: draft.reference,
          amount,
        };
        setData((d) => ({
          ...d,
          gifts: [
            {
              id: giftId,
              eventId: event.id,
              entryId: input.entryId,
              name: input.name,
              alias: input.alias,
              service: current.service,
              amount,
              reference: draft.reference,
              previewOnly: current.previewOnly !== false,
              status: "unconfirmed",
              date: new Date().toISOString().slice(0, 10),
            },
            ...d.gifts.filter((x) => x.reference !== draft.reference),
          ],
        }));
      }
      update({ handoff, giftInput: input });
      setGiftSaved(true);
      notify("Gift details recorded as unconfirmed. No transfer was made.");
      go(base + "/handoff");
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Review the current recipient before continuing.",
      );
    }
  }
  async function validateHandoff() {
    if (!draft.handoff || !draft.giftInput || !canGift) return false;
    if (mode === "server")
      return !!(await actions.prepareGift(event.token, draft.giftInput));
    try {
      const current = reviewDestination(
        event.destinations,
        draft.handoff.service,
        draft.handoff.version,
      );
      return (
        current.identifier === draft.handoff.identifier &&
        current.recipient === draft.handoff.recipient &&
        (current.previewOnly !== false) === draft.handoff.previewOnly
      );
    } catch {
      return false;
    }
  }
  if (step === "save-the-date" && !["paused", "closed"].includes(state))
    return event.saveTheDate ? (
      <section className="save-the-date-guest">
        <Heading eyebrow="A date to remember" title="Save the date." />
        <DesignCanvas
          value={event.saveTheDate}
          artUrl={designArtworkUrl(event.saveTheDate, event.token)}
          label="Your host’s save-the-date"
          animate={invitationPlaying}
        />
        {event.saveTheDate.gif && (
          <button
            type="button"
            className="text-link"
            disabled={reduced}
            onClick={() => setInvitationPlaying(!invitationPlaying)}
          >
            {invitationPlaying
              ? "Pause save-the-date GIF"
              : "Play save-the-date GIF"}
          </button>
        )}
        <p>
          {formatDate(event.date)}
          {event.location ? " · " + event.location : ""}
        </p>
        <p>
          Your host is making room for something special. Keep the date; your
          invitation has all the details.
        </p>
        <Link className="primary" to={base}>
          View event invitation ↗
        </Link>
        {state === "scheduled" && (
          <p className="small">
            Cards and gifts aren’t open yet. Your host will let you know when
            they are.
          </p>
        )}
      </section>
    ) : (
      <Empty title="Your save-the-date is not available.">
        <p>Check with your host for the latest invitation.</p>
        <Link to={base}>View event invitation</Link>
      </Empty>
    );
  if (["paused", "scheduled", "closed"].includes(state))
    return (
      <>
        <Heading eyebrow={event.type} title={event.title} />
        <Empty
          title={
            state === "scheduled"
              ? "A little early, and so welcome."
              : state === "paused"
                ? "This invitation is taking a little pause."
                : "A beautiful chapter, now complete."
          }
        >
          <p>
            {state === "scheduled"
              ? "Your host will let you know when cards open."
              : state === "paused"
                ? "Please check back or reach your host through a channel you know."
                : "This event is no longer accepting cards or gifts. Thank you for being part of it."}
          </p>
        </Empty>
      </>
    );
  if (
    !["landing", "card", "review", "gift", "handoff", "thanks"].includes(step)
  )
    return (
      <Empty title="This page isn’t part of your invitation.">
        <Link className="primary" to={base}>
          Return to the event
        </Link>
      </Empty>
    );
  if ((step === "card" || step === "review") && !canContribute)
    return (
      <Empty title="The cards are gathered. The love continues.">
        <p>
          New cards and photos are closed. Wedding gifts remain optional while
          the gift window is open.
        </p>
        {canGift && services.length > 0 && (
          <Link to={base + "/gift"} className="primary">
            Leave a gift
          </Link>
        )}
      </Empty>
    );
  if (step === "landing")
    return (
      <section className="invitation">
        {event.invitation ? (
          <div className="invitation-design-preview">
            <DesignCanvas
              value={event.invitation}
              artUrl={designArtworkUrl(event.invitation, event.token)}
              label="Your host’s invitation"
              animate={invitationPlaying}
            />
            {event.invitation.gif && (
              <button
                type="button"
                className="text-link"
                disabled={reduced}
                onClick={() => setInvitationPlaying(!invitationPlaying)}
              >
                {invitationPlaying
                  ? "Pause invitation GIF"
                  : "Play invitation GIF"}
              </button>
            )}
          </div>
        ) : (
          <div className="invitation-image">
            <img
              src={coverPhotoUrl(event.cover, event.token)}
              alt=""
            />
          </div>
        )}
        <div className="invitation-copy">
          <p className="eyebrow">Leave a card for</p>
          <h1>{event.hosts || event.title}</h1>
          <p className="invitation-date">
            {formatDate(event.date)}
            {event.location && (
              <>
                <br />
                {event.location}
              </>
            )}
          </p>
          <div className="fine-rule" />
          <p>{event.welcome}</p>
          {canContribute ? (
            <>
              <p><strong>Cards are {cardPrice} each.</strong> No app or account needed.</p>
              <div className="audit-bottom-action">
                <Link to={base + "/card"} className="primary">Write your card</Link>
              </div>
            </>
          ) : (
            <Notice>{services.length ? "Cards are closed. Gifts are still open." : "Cards are closed."}</Notice>
          )}
          {services.length > 0 && (
            <Link to={base + "/gift"} className="text-link">Leave an optional gift</Link>
          )}
        </div>
      </section>
    );
  if (step === "handoff") {
    if (!draft.handoff)
      return (
        <Empty title="Review your gift details first.">
          <Link to={base + "/gift"} className="primary">
            Review recipient
          </Link>
        </Empty>
      );
    return (
      <ProviderHandoff
        key={draft.handoff.giftId + draft.handoff.service}
        handoff={draft.handoff}
        base={base}
        validate={validateHandoff}
      />
    );
  }
  if (step === "thanks")
    return (
      <section className="thank-you">
        <span className="script-accent">what a lovely thing to leave</span>
        <h1>
          {draft.submitted
            ? "Your words have a home."
            : giftSaved ||
                data.gifts.some((x) => x.reference === draft.reference)
              ? "Your gift details are with the host."
              : "Thank you for being here."}
        </h1>
        <p>
          {draft.submitted
            ? `A little piece of your love is now in ${event.hosts}’s card box${mode === "server" ? "." : " on this device."}`
            : "Every thoughtful gesture means something."}
        </p>
        {(giftSaved ||
          draft.handoff ||
          data.gifts.some((x) => x.reference === draft.reference)) && (
          <Notice>
            Your gift is unconfirmed until the host checks their payment
            account. No transfer was made here.
          </Notice>
        )}
        {draft.submitted && (
          <div className="thank-you-card">
            <Card entry={{ ...draft, premium }} guestToken={event.token} />
          </div>
        )}
        {premium && (
          <p className="small">
            Your Signature edition is included with your delivered card.
          </p>
        )}
        <Link to={base} className="secondary">
          Back to the occasion
        </Link>
      </section>
    );
  if (step === "gift")
    return (
      <>
        <Heading
          eyebrow={"For " + event.hosts}
          title="A little extra, if you’d like."
        />
        <div className="guest-stepper" aria-label="Your progress">
          <Link to={base}>Occasion</Link>
          <span aria-current="step">Optional gift</span>
        </div>
        {!canGift || !services.length ? (
          <Empty title="Words are more than enough.">
            <p>Gift services aren’t available for this occasion.</p>
            <Link
              to={canContribute ? base + "/card" : base}
              className="primary"
            >
              {canContribute ? "Leave a card instead" : "Back to the occasion"}
            </Link>
          </Empty>
        ) : (
          <div className="guest-layout">
            <form className="panel" onSubmit={saveGift}>
              <p className="eyebrow">Keep your gift easy to recognize</p>
              <h2>Help your host connect the dots.</h2>
              <label htmlFor="gift-name">The name your host knows you by</label>
              <input
                id="gift-name"
                required
                maxLength={80}
                value={draft.name}
                onChange={(e) => update({ name: e.target.value })}
              />
              <label htmlFor="gift-alias">
                Your name in the payment app{" "}
                <span className="optional">optional</span>
              </label>
              <input
                id="gift-alias"
                value={alias}
                maxLength={80}
                onChange={(e) => setAlias(e.target.value)}
                placeholder="For example, J. Lee"
              />
              <label htmlFor="gift-amount">
                Intended gift amount{" "}
                <span className="optional">optional · USD</span>
              </label>
              <input
                id="gift-amount"
                type="number"
                min="1"
                max="10000"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <fieldset>
                <legend>Choose an available service</legend>
                <div className="segmented">
                  {services.map((s) => (
                    <button
                      type="button"
                      key={s.service}
                      aria-pressed={selected.service === s.service}
                      onClick={() => {
                        setService(s.service);
                        setAck(false);
                      }}
                    >
                      {s.service}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="destination">
                <p className="eyebrow">
                  Host-supplied destination · version {selected.version}
                </p>
                <strong>{selected.recipient}</strong>
                <dl>
                  <dt>Service</dt>
                  <dd>{selected.service}</dd>
                  <dt>Exact identifier</dt>
                  <dd>{selected.identifier}</dd>
                </dl>
              </div>
              <label className="check">
                <input
                  type="checkbox"
                  checked={ack}
                  onChange={(e) => setAck(e.target.checked)}
                />
                <span>
                  I will check the exact recipient inside {selected.service}. If
                  it differs, I will stop and contact my host.
                </span>
              </label>
              <p className="small">
                Next, review the handoff to {selected.service}. Fictional
                recipients stay in preview. Host-configured recipients can open
                the service; no payment is submitted by this site.
              </p>
              {error && (
                <p role="alert" className="field-error">
                  {error}
                </p>
              )}
              <button className="primary" disabled={!ack || busy}>
                Save gift details
              </button>
              <div className="buttons">
                <Link
                  to={
                    draft.submitted
                      ? base + "/thanks"
                      : canContribute
                        ? base + "/card"
                        : base
                  }
                  className="text-link"
                >
                  {draft.submitted
                    ? "Skip gift and finish"
                    : canContribute
                      ? "Leave a card instead"
                      : "Back to the occasion"}
                </Link>
              </div>
            </form>
            <aside className="panel matching-note">
              <span className="script-accent">a little detail that helps</span>
              <h2>Make your gift unmistakably yours.</h2>
              <p>
                Copy this reference into the payment memo if your service
                supports one. It helps your host distinguish guests with similar
                names.
              </p>
              <label htmlFor="gift-reference">Your matching reference</label>
              <input id="gift-reference" value={draft.reference} readOnly />
              <button
                className="secondary"
                onClick={() => copy(draft.reference, notify)}
              >
                Copy reference
              </button>
              <p className="small">
                A reference is a matching aid, not a provider transaction ID or
                proof of payment. You never need to share bank details or a
                payment screenshot.
              </p>
            </aside>
          </div>
        )}
      </>
    );
  if (step === "review")
    return (
      <>
        <Heading title="Ready to send?" />
        <div className="guest-layout guest-card-review">
          <div className="live-card">
            <Card
              guestToken={event.token}
              showEdition={!paidCollection}
              previewDraft={!draft.premiumDraftId && !draft.submitted}
              entry={{
                ...draft,
                premium: !!draft.premiumEdition,
                gif: data.flags.gifs ? draft.gif : undefined,
              }}
            />
          </div>
          <section className="panel review-panel">
            <h2>{paidCollection ? "Send your card" : cardPrice + " per card"}</h2>
            {draft.premiumEdition && draft.premiumDraftId && (
              <PurchasePanel
                product="premium-card"
                targetId={draft.premiumDraftId}
                prefix={`/api/invitations/${event.token}/billing`}
                back={base + "/review"}
                beforeSend
                concise={paidCollection}
                onAccess={setPremium}
              />
            )}
            {error && <p role="alert">{error}</p>}

            <p>From {draft.name || "you"}</p>
            <p className="small">
              {event.includesNewCards
                ? `Your card goes to ${event.hosts} to keep and share.`
                : draft.consent
                ? "Included in the host’s event book if they choose to keep it."
                : "Visible to the host only. Excluded from the event book."}
            </p>
            {paidCollection && !draft.premiumDraftId && !draft.submitted && (
              <p>Finish your draft before checkout.</p>
            )}
            <div className={premium ? "buttons audit-bottom-action" : "buttons"}>
              {draft.submitted ? (
                <Link to={base + "/thanks"} className="primary">
                  View your sent card
                </Link>
              ) : ((!paidCollection && !draft.premiumEdition) || premium) && (
                <button
                  className="primary"
                  disabled={
                    busy ||
                    preparing ||
                    !draft.name.trim() ||
                    !draft.note.trim()
                  }
                  onClick={submit}
                >
                  {busy || preparing ? "Sending your card…" : "Send my card"}
                </button>
              )}
              <Link to={base + "/card"} className="secondary">
                Keep editing
              </Link>
            </div>
          </section>
        </div>
      </>
    );
  const relationshipField = (
    <label className="guest-relationship">How do you know them? <small>(optional)</small>
      <select value={draft.relationship || ""} onChange={event => update({
        relationship: relationships.find(choice => choice === event.target.value),
      })}>
        <option value="">Choose a relationship</option>
        {relationships.map(choice => <option key={choice} value={choice}>{choice === "Neighbours" ? "Neighbors" : choice}</option>)}
      </select>
    </label>
  );
  if (step === "card")
    return (
      <form onSubmit={review} className="streamlined-guest">
        {draft.submitted ? (
          <Link className="primary" to={base + "/thanks"}>View your sent card</Link>
        ) : !editing || !draft.design ? (
          <>
            <Heading title={`Pick a card for ${event.hosts || event.title}`} />
            <DraftsRow library={compositions} onResume={row => openDesign(row.design, row.id)} />
            {draft.design && !draft.compositionId && !compositions.records.length && <button type="button" className="secondary"
              onClick={() => open(draft.design!.edition || draft.design!.template)}>Resume saved card</button>}
            {candidate && <NewCardDialog onKeep={() => {
              setCandidate(undefined);
              if (draft.design) open(draft.design.edition || draft.design.template, selectedDraft || undefined);
            }} onStart={() => openDesign(candidate)} />}
            <TemplateGallery
              guest
              value={createDesign("card", event.type, "blank")}
              defaultOccasion={/baby|gender reveal|sip and see/i.test(event.type) ? "Baby"
                : /wedding|bridal|engagement/i.test(event.type) ? "Wedding"
                : /birthday|sweet 16|quince/i.test(event.type) ? "Birthday"
                : /graduation/i.test(event.type) ? "Graduation"
                : /wake|remembrance|celebration of life/i.test(event.type) ? "Remembrance" : ""}

              onChoose={design => {
                if (compositions.unsaved) setCandidate(design);
                else openDesign(design);
              }}
            />
          </>
        ) : (
          <>
            <h1 className="composer-step">Leave a card · Personalize</h1>
            <DraftConflict library={compositions} onResume={openDesign} />
            <DesignEditor value={draft.design} allowGif={false} guest
              nextAction={<button type="button" className="primary" onClick={() => {
                const signature = document.getElementById("guest-name");
                signature?.focus({ preventScroll: true });
                signature?.scrollIntoView({ block: "center" });
              }}><span className="studio-action-label">Continue</span></button>}
              sender={draft.name} recipient={event.hosts || event.title}
              onTemplates={gallery}
              draftStatus={compositions.status || (draftStorageError ? "Draft is open in this tab" : undefined)}
              artUrl={designArtworkUrl(draft.design, event.token)}
              onChange={design => {
                compositions.save(design);
                update({ design, style: design.template, compositionId: selectedDraft || history.state?.draftId || undefined, note: design.blocks.find(block => block.id === "message")?.text || "" });
              }} />
            <label htmlFor="guest-name">Your name</label>
            <input id="guest-name" required maxLength={textLimits.sender} autoComplete="name" value={draft.name}
              aria-describedby="guest-name-limit"
              onChange={(e) => update({ name: e.target.value })} />
            <FieldLimit id="guest-name-limit" value={draft.name} limit={textLimits.sender} />
            {mode !== "server" && (
              <><label htmlFor="guest-photo">Photo (optional)</label>
                <input type="file" id="guest-photo" accept="image/jpeg,image/png,image/webp"
                  onChange={e => void photo(e.target.files?.[0])} /></>
            )}
            {relationshipField}
            {event.includesNewCards ? (
              <p className="small">Your card goes to {event.hosts} to keep and share.</p>
            ) : <details>
              <summary>Card options</summary>
              <label className="check">
                <input type="checkbox" checked={draft.consent} onChange={(e) => update({ consent: e.target.checked })} />
                Include my card in their keepsake book.
              </label>
            </details>}
            {error && <p role="alert">{error}</p>}
            {!draft.note.trim() && <p>Add a message to continue.</p>}
            <div className="audit-bottom-action">
              <button className="primary" disabled={busy || preparing || !draft.note.trim() || !draft.name.trim()}>
                {paidCollection ? "Continue · " + cardPrice : "Review my card"}
              </button>
            </div>
          </>
        )}
      </form>
    );
  return (
    <>
      <Heading
        eyebrow={"A note for " + event.hosts}
        title="Find the card. Make it yours."
      />
      <ol className="guest-stepper">
        <li aria-current="step">01 · Your card</li>
        <li>02 · Review</li>
        <li>03 · Optional gift</li>
      </ol>
      {draft.submitted ? (
        <Empty title="Your card is already in the box.">
          <Link to={base + "/thanks"} className="primary">
            View your card
          </Link>
        </Empty>
      ) : (
        <form onSubmit={review} className="composer">
          <div className="composer-controls">
            <section className="panel">
              <p className="eyebrow">01 · Start with a little beauty</p>
              <PremiumCardChoices
                value={draft.premiumEdition}
                onChange={(edition) => {
                  const option = premiumEditions.find((e) => e.id === edition);
                  update({
                    premiumEdition: edition,
                    ...(option
                      ? {
                          style: option.template,
                          artId: undefined,
                          design: draft.design
                            ? {
                                ...applyTemplate(draft.design, option.template),
                                premiumEdition: edition,
                              }
                            : undefined,
                        }
                      : {
                          id: uid(),
                          premiumDraftId: undefined,
                          design: draft.design
                            ? { ...draft.design, premiumEdition: undefined }
                            : undefined,
                        }),
                  });
                }}
              />
              <button
                type="button"
                className="secondary full"
                onClick={() => {
                  const saved = readDesignDraft("card");
                  if (!saved) {
                    notify(
                      "Explore The Cards and save a design first, or choose a template here.",
                    );
                    return;
                  }
                  update({
                    design: saved,
                    premiumEdition: saved.premiumEdition,
                    style: saved.template,
                    gif: saved.gif,
                    note:
                      saved.blocks.find((b) => b.id === "message")?.text ||
                      draft.note,
                    name: draft.name,
                  });
                  notify("Your saved card design is ready to personalize.");
                }}
              >
                Use my saved card design
              </button>
              {!draft.design && (
                <button
                  type="button"
                  className="secondary full"
                  onClick={() => {
                    const design = createDesign(
                      "card",
                      event.type,
                      draft.style === "ai-art" ? "botanical" : draft.style,
                    );
                    const filled = {
                      ...design,
                      blocks: design.blocks.map((b) =>
                        b.id === "message"
                          ? { ...b, text: draft.note }
                          : b.id === "signature"
                            ? {
                                ...b,
                                text:
                                  "With love,\n" + (draft.name || "Your name"),
                              }
                            : b,
                      ),
                    };
                    update({ design: withDesignGif(filled, draft.gif) });
                  }}
                >
                  Edit text on this card
                </button>
              )}
              {draft.design && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => update({ design: undefined })}
                >
                  Use the standard card layout
                </button>
              )}
              <label htmlFor="design-category">
                Browse {designs.length} designs
              </label>
              <select
                id="design-category"
                value={designCategory}
                onChange={(event) => setDesignCategory(event.target.value)}
              >
                {[
                  "All designs",
                  ...new Set(designs.map((design) => design.category)),
                ].map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
              <fieldset className="design-choices">
                <legend>Choose your card design</legend>
                {designs
                  .filter(
                    (design) =>
                      designCategory === "All designs" ||
                      design.category === designCategory,
                  )
                  .map((design) => (
                    <label
                      key={design.id}
                      className={draft.style === design.id ? "chosen" : ""}
                    >
                      <input
                        type="radio"
                        name="design"
                        value={design.id}
                        checked={draft.style === design.id}
                        onChange={() =>
                          update({
                            style: design.id,
                            artId: undefined,
                            design: draft.design
                              ? applyTemplate(draft.design, design.id)
                              : "collection" in design
                                ? {
                                    ...createDesign(
                                      "card",
                                      event.type,
                                      design.id,
                                    ),
                                    blocks: createDesign(
                                      "card",
                                      event.type,
                                      design.id,
                                    ).blocks.map((b) =>
                                      b.id === "message"
                                        ? { ...b, text: draft.note }
                                        : b.id === "signature"
                                          ? {
                                              ...b,
                                              text:
                                                "With love,\n" +
                                                (draft.name || "Your name"),
                                            }
                                          : b,
                                    ),
                                  }
                                : undefined,
                          })
                        }
                      />
                      <span
                        className={"design-swatch swatch-" + design.id}
                        style={{
                          background: design.paper,
                          color: design.accent,
                          borderColor: design.accent,
                        }}
                        aria-hidden="true"
                      />
                      <span>{design.name}</span>
                    </label>
                  ))}
                {draft.generatedArtId && (
                  <label className={draft.style === "ai-art" ? "chosen" : ""}>
                    <input
                      type="radio"
                      name="design"
                      value="ai-art"
                      checked={draft.style === "ai-art"}
                      onChange={() =>
                        update({ style: "ai-art", artId: draft.generatedArtId })
                      }
                    />
                    <span className="design-swatch" aria-hidden="true">
                      ✦
                    </span>
                    <span>Your AI card</span>
                  </label>
                )}
              </fieldset>
              {data.flags.assistance && (
                <>
                  <button
                    type="button"
                    className="secondary full"
                    aria-expanded={aiOpen}
                    aria-controls="ai-card-options"
                    onClick={() => setAiOpen(!aiOpen)}
                  >
                    Make a card with AI
                  </button>
                  {aiOpen && (
                    <div id="ai-card-options">
                      <AiCardComposer
                        token={event.token}
                        csrfToken={actions.guestCsrf(event.token)}
                        artId={draft.generatedArtId}
                        onGenerated={(id) => update({ generatedArtId: id })}
                        onChoose={(id) =>
                          update({
                            style: "ai-art",
                            artId: id,
                            design: undefined,
                          })
                        }
                      />
                    </div>
                  )}
                </>
              )}
            </section>
            <section className="panel">
              <p className="eyebrow">02 · Add the part only you can write</p>
              <label htmlFor="sender-name">Your name</label>
              <input
                id="sender-name"
                required
                maxLength={textLimits.sender}
                aria-describedby="guest-sender-name-limit"
                autoComplete="name"
                value={draft.name}
                onChange={(e) => update({ name: e.target.value })}
              />
              <FieldLimit id="guest-sender-name-limit" value={draft.name} limit={textLimits.sender} />
              <label htmlFor="note">Your note</label>
              <textarea
                id="note"
                required
                rows={7}
                maxLength={textLimits.message}
                value={draft.note}
                onChange={(e) => update({ note: e.target.value })}
                placeholder="Start with a memory. End with a little love."
                aria-describedby="note-count"
              />
              <FieldLimit id="note-count" value={draft.note} limit={textLimits.message} />
              {data.flags.assistance && (
                <>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => setSuggestions(!suggestions)}
                    aria-expanded={suggestions}
                    aria-controls="writing-prompts"
                  >
                    Need a little starting point?
                  </button>
                  {suggestions && (
                    <WritingAssist
                      hosts={event.hosts}
                      onChoose={(text) => update({ note: text.slice(0, textLimits.message) })}
                    />
                  )}
                </>
              )}
            </section>
            {draft.design && (
              <section className="panel">
                <details>
                  <summary>Make the layout yours</summary>
                  <DesignEditor
                    guest
                    value={draft.design}
                    allowGif={false}
                    artUrl={
                      draft.style === "ai-art" && draft.artId
                        ? `/api/invitations/${encodeURIComponent(event.token)}/art/${draft.artId}`
                        : designArtworkUrl(draft.design)
                    }
                    onChange={(design) =>
                      update({
                        design,
                        note:
                          design.blocks.find((b) => b.id === "message")?.text ??
                          draft.note,
                      })
                    }
                  />
                </details>
              </section>
            )}
            <section className="panel">
              <p className="eyebrow">03 · A memory, a little personality</p>
              <label htmlFor="card-photo">
                Add a photo <span className="optional">optional</span>
              </label>
              <input
                id="card-photo"
                type="file"
                disabled={mode === "server"}
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => photo(e.target.files?.[0])}
                aria-describedby="photo-help"
              />
              <p id="photo-help" className="small">
                {mode === "server"
                  ? "Private photo uploads are not connected yet. Your note and selected GIF can be sent without a photo."
                  : "One JPG, PNG or WebP, up to 2 MB. Use an image you have permission to share."}
              </p>
              {draft.photo && (
                <button
                  className="text-link"
                  type="button"
                  onClick={() => update({ photo: undefined })}
                >
                  Remove photo
                </button>
              )}
              {data.flags.gifs && (
                <>
                  <div className="buttons">
                    <button
                      type="button"
                      className="secondary"
                      ref={gifToggle}
                      onClick={() => setGifOpen(!gifOpen)}
                      aria-expanded={gifOpen}
                      aria-controls="gif-library"
                    >
                      {draft.gif ? "Change GIF" : "Add a GIF"} +
                    </button>
                    {draft.gif && (
                      <button
                        className="text-link"
                        type="button"
                        onClick={() => update({ gif: undefined })}
                      >
                        Remove GIF
                      </button>
                    )}
                  </div>
                  {gifOpen && (
                    <GifPicker
                      selected={draft.gif}
                      onChoose={(id) => {
                        update({ gif: id });
                        setPlaying(true);
                        setGifOpen(false);
                        requestAnimationFrame(() => gifToggle.current?.focus());
                      }}
                    />
                  )}
                </>
              )}
              {relationshipField}
            {event.includesNewCards ? (
              <p className="small">Your card goes to {event.hosts} to keep and share.</p>
            ) : <label className="check">
                <input
                  type="checkbox"
                  checked={draft.consent}
                  onChange={(e) => update({ consent: e.target.checked })}
                />
                <span>
                  Include my card and attached photo in the host’s event book.
                  Otherwise, keep them for the host only.
                </span>
              </label>}
            </section>
            {error && (
              <p role="alert" className="field-error">
                {error}
              </p>
            )}
            {draftStorageError && (
              <Notice>
                Your draft cannot be saved by this browser. Keep this page open
                or remove a photo to free space.
              </Notice>
            )}
            <button className="primary full" disabled={busy || preparing}>
              {preparing ? "Preparing your card…" : "Review my card ↗"}
            </button>
          </div>
          <aside className="card-preview-column">
            <div
              className="live-card"
              role="region"
              aria-label="Your card preview"
              tabIndex={0}
            >
              <p className="eyebrow">Your words, taking shape</p>
              <Card
                guestToken={event.token}
                entry={{
                  ...draft,
                  gif: data.flags.gifs ? draft.gif : undefined,
                }}
                animate={playing && !reduced}
              />
              {draft.gif && data.flags.gifs && !reduced && (
                <button
                  className="secondary"
                  type="button"
                  onClick={() => setPlaying(!playing)}
                >
                  {playing ? "Pause GIF" : "Play GIF"}
                </button>
              )}
              <p className="small">
                Your note stands on its own.
                <br />
                No gift is ever required.
              </p>
            </div>
          </aside>
        </form>
      )}
    </>
  );
}
