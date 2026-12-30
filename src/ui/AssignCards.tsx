import { useRef, useState } from "react";
import {
  RecipientPicker,
  recipientError,
  type Recipient,
} from "./RecipientPicker";
import {
  cardDesignWithNote,
  createDesign,
  type DesignDocument,
} from "../modules/design/contracts";
import { foldCard } from "../modules/design/folded-card";
import { DesignCanvas, DesignEditor, designArtworkUrl } from "./DesignEditor";
import { TemplateGallery } from "./TemplateGallery";
import { go, Link } from "./shared";
import { wire, type Line, type Store } from "./useCart";
const note = (design: DesignDocument) =>
  design.blocks.find((b) => b.id === "message")?.text || "";
const address = (p: Recipient) => (p.channel === "sms" ? p.phone : p.email);
const person = (p: Recipient) => p.name || address(p);
type Choice = {
  design: DesignDocument;
  people: Recipient[];
  requestKey: string;
};
export function AssignCards({ store }: { store: Store }) {
  const [people, setPeople] = useState<Recipient[]>([]),
    [designs, setDesigns] = useState(new Map<string, DesignDocument>()),
    [started, start] = useState(false),
    [active, select] = useState(""),
    [edit, setEdit] = useState<DesignDocument>(),
    [writing, write] = useState(""),
    [progress, show] = useState("");
  const requests = useRef<Choice[]>([]);
  const count = people.filter((p) => designs.has(address(p))).length;
  const remaining = Math.max(0, 100 - store.cart.quantity);
  const current = people.find((p) => address(p) === active);
  function change(key: string, d: DesignDocument) {
    setDesigns((prev) => new Map(prev).set(key, d));
  }
  function groups() {
    const map = new Map<string, Choice>();
    for (const p of people) {
      const design = designs.get(address(p))!;
      const key = JSON.stringify(design);
      const group = map.get(key) || {
        design,
        people: [],
        requestKey: crypto.randomUUID(),
      };
      group.people.push(p);
      map.set(key, group);
    }
    return [...map.values()];
  }
  async function save() {
    if (!requests.current.length) {
      const choices = groups();
      if (choices.length + store.cart.lines.length > 100)
        throw Error("Use up to 100 different cards in one cart.");
      requests.current = choices;
    }
    let index = 0;
    for (const { design, people: list, requestKey } of requests.current) {
      show("Adding card " + ++index + " of " + requests.current.length + "…");
      const line = await store.call<Line>("/lines", { requestKey, design });
      for (let i = 0; i < list.length; i += 100) {
        const result = await store.call<{ rejected: { message: string }[] }>(
          "/lines/" + line.id + "/recipients",
          {
            requestKey: requestKey + "-" + i,
            recipients: list.slice(i, i + 100).map(wire),
          },
        );
        if (result.rejected.length)
          throw Error(
            result.rejected[0].message +
              " Open the cart to review the saved lines.",
          );
      }
    }
    go("/cart");
  }
  if (progress)
    return (
      <div className="direct-page bulk-page bulk-stack cart-page">
        <p role="status">
          {store.busy ? progress : "Some cards still need attention."}
        </p>
        {!store.busy && (
          <>
            <button className="primary" onClick={() => store.run(save)}>
              Try again
            </button>
            <Link className="secondary" to="/cart">
              Review cart
            </Link>
          </>
        )}
      </div>
    );
  if (current && edit)
    return (
      <div className="direct-page is-composing">
        <h1 className="composer-step">Edit card for {person(current)}</h1>
        <DesignEditor
          value={edit}
          onChange={setEdit}
          onTemplates={() => setEdit(undefined)}
          artUrl={designArtworkUrl(edit)}
          allowGif={false}
          nextAction={
            <button
              className="primary"
              type="button"
              onClick={() => {
                change(active, edit);
                select("");
                setEdit(undefined);
              }}
            >
              Use this design
            </button>
          }
        />
      </div>
    );
  return (
    <div className="direct-page bulk-page bulk-stack cart-page assign-cards">
      <header>
        <h1>Different card for each person</h1>
        <p>
          {started
            ? count + " of " + people.length + " chosen"
            : "Add people first, then choose each card and write the notes in one place."}
        </p>
      </header>
      {!started ? (
        <>
          <RecipientPicker
            people={people}
            onChange={setPeople}
            limit={remaining}
            card
          />
          <button
            type="button"
            className="primary"
            disabled={
              !people.length || people.some((p) => recipientError(p, true))
            }
            onClick={() => start(true)}
          >
            Choose cards
          </button>
        </>
      ) : (
        <>
          {current && (
            <section
              className="direct-panel"
              ref={(el) => el?.scrollIntoView({ block: "start" })}
            >
              <div className="bulk-count">
                <h2>Choose for {person(current)}</h2>
                <button className="secondary" onClick={() => select("")}>
                  Cancel
                </button>
              </div>
              <TemplateGallery
                value={
                  designs.get(active) ||
                  createDesign("card", "Birthday", "blank")
                }
                onChoose={(d) => {
                  const design = foldCard({ ...d, premiumEdition: "gilded" });
                  change(active, design);
                  select("");
                  if (!note(design)) write(active);
                }}
              />
            </section>
          )}
          <section className="direct-panel bulk-fields" hidden={!!current}>
            {people.map((p) => {
              const key = address(p),
                design = designs.get(key);
              return (
                <article className="bulk-line assign-line" key={key}>
                  <div className="cart-thumb">
                    {design ? (
                      <DesignCanvas
                        value={design}
                        face="front"
                        still
                        artUrl={designArtworkUrl(design)}
                      />
                    ) : (
                      <span aria-hidden="true">＋</span>
                    )}
                  </div>
                  <div>
                    <h2 className="bulk-title">{person(p)}</h2>
                    {design && (
                      <p>
                        {design.blocks.find(
                          (b) =>
                            b.id === "cover-greeting" || b.id === "heading",
                        )?.text || design.occasion}
                      </p>
                    )}
                    {design && (writing === key || !note(design)) && (
                      <label>
                        Note for {person(p)}
                        <textarea
                          maxLength={600}
                          value={note(design)}
                          onChange={(e) =>
                            change(
                              key,
                              cardDesignWithNote(design, e.target.value),
                            )
                          }
                        />
                      </label>
                    )}
                    <div className="bulk-row">
                      <button className="secondary" onClick={() => select(key)}>
                        {design ? "Change" : "Choose a card"}
                      </button>
                      {design && (
                        <>
                          <button
                            className="secondary"
                            onClick={() => write(writing === key ? "" : key)}
                          >
                            {writing === key ? "Done" : "Edit note"}
                          </button>
                          <button
                            className="secondary"
                            onClick={() => {
                              select(key);
                              setEdit(design);
                            }}
                          >
                            Edit design
                          </button>
                          {count < people.length && (
                            <button
                              className="secondary"
                              onClick={() => {
                                const next = new Map(designs);
                                for (const r of people)
                                  if (!next.has(address(r)))
                                    next.set(address(r), design);
                                setDesigns(next);
                              }}
                            >
                              Use this card for the rest
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
            <button
              className="primary"
              disabled={
                store.busy ||
                people.some((p) => {
                  const d = designs.get(address(p));
                  return !d || !note(d).trim();
                })
              }
              onClick={() => store.run(save)}
            >
              Add cards to cart
            </button>
            <button className="secondary" onClick={() => start(false)}>
              Edit people
            </button>
          </section>
        </>
      )}
    </div>
  );
}
