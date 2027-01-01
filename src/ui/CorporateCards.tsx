import { useEffect, useState, useRef } from "react";
import { useEditorTemplates } from "./editorTemplates";
import { DesignCanvas } from "./DesignEditor";
import { createDesign, type DesignDocument } from "../modules/design/contracts";
import { companyCards } from "../modules/design/company-cards";
import { foldCard } from "../modules/design/folded-card";
import { estimate, services, tiers } from "../modules/billing/corporate";
import { parseCampaign } from "../modules/contacts/csv";
import { useCart } from "./useCart";
import { go, Link } from "./shared";
import { money } from "./CartSummary";
import "./corporate.css";

const categories = [
  "New Year",
  "Thank You",
  "Christmas",
  "Congratulations",
  "Birthday",
];
const matches = (s: string, category: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .includes(category.toLowerCase().replace(/[^a-z]/g, ""));
const presets = [25, 50, 100, 250, 500, 1000, 2500];
async function logoData(file: File) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 3000000
  )
    throw Error("Choose a PNG, JPEG or WebP under 3 MB.");
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    for (const width of [240, 160, 96]) {
      const ratio = Math.min(1, width / img.width, width / 2 / img.height);
      canvas.width = Math.max(1, Math.round(img.width * ratio));
      canvas.height = Math.max(1, Math.round(img.height * ratio));
      canvas
        .getContext("2d")!
        .drawImage(img, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/png");
      if (url.length <= 24000) return url;
    }
    throw Error("Use a simpler logo.");
  } finally {
    img.close();
  }
}
export default function CorporateCards() {
  const { items, options, catalogStatus, retry } = useEditorTemplates(
    createDesign("card", "Birthday", "blank"),
    false,
  );
  const [filter, choose] = useState("Featured");
  const [selection, pick] = useState<{
    name: string;
    design: DesignDocument;
  }>();
  const [count, change] = useState("250"),
    [annual, mode] = useState(false),
    [company, setCompany] = useState(""),
    [logo, setLogo] = useState(""),
    [department, setDepartment] = useState("");
  const [email, setEmail] = useState(""),
    [date, setDate] = useState(""),
    [wanted, setWanted] = useState<string[]>([]),
    [sent, receipt] = useState(""),
    [quote, setQuote] = useState(false),
    [check, checked] = useState("");
  const { cart, session, call, busy, run, error, setError } = useCart();
  const [availability, setAvailability] = useState<{
    team: boolean;
    limit: number;
    availableToday: number;
  }>();
  const key = useRef(crypto.randomUUID());
  useEffect(() => {
    if (!session || session.restricted) return;
    let live = true;
    call<{ team: boolean; limit: number; availableToday: number }>("/corporate")
      .then((a) => {
        if (live) setAvailability(a);
      })
      .catch((e) => setError(e.message));
    return () => {
      live = false;
    };
  }, [session]);
  const published = items.filter(
    (i) =>
      !i.design.blocks.some((b) => b.text.trim()) &&
      !/2026|photo|family|portrait/i.test(i.name),
  );
  const originals = options.filter((i) =>
    /^(scene-card-(surf|manhattan)|press-card-(wish|delft)|card-ny-03)-v/.test(
      i.id,
    ),
  );
  const all = [...published, ...companyCards, ...originals];
  const groups = categories
    .map((name) => ({
      name,
      list: all.filter(
        (i) =>
          matches(i.category, name) && !("tone" in i && i.tone === "Cheeky"),
      ),
    }))
    .filter((g) => g.list.length);
  const covers =
    filter === "Featured"
      ? [
          groups[0]?.list[0],
          companyCards[1],
          groups[2]?.list[0],
          companyCards[4],
          groups[0]?.list[1],
          companyCards[3],
          groups[4]?.list[0],
          groups[1]?.list[2] || companyCards[2],
        ].filter((i, n, a) => i && a.indexOf(i) === n)
      : groups.find((g) => g.name === filter)?.list || [];
  const qty = Number(count),
    valid = Number.isInteger(qty) && qty > 0 && qty <= 5000;
  const price = valid ? estimate(qty, annual) : null;
  const eligible =
    valid &&
    !annual &&
    availability &&
    qty <= availability.limit &&
    (qty < 25 || availability.team);
  const requestOnly = quote || annual;
  const chosen = selection ?? companyCards[0];
  const jump = () =>
    requestAnimationFrame(() =>
      document.getElementById("estimate")?.scrollIntoView({ block: "start" }),
    );
  async function submit() {
    if (!price) throw Error("Enter 1 to 5,000 recipients.");
    if (requestOnly) {
      const result = await call<{ id: string }>("/inquiry", {
        requestKey: key.current,
        company,
        email,
        date,
        annual,
        quantity: qty,
        services: wanted,
        consent: true,
        design: selection?.name || "",
      });
      receipt(result.id.slice(0, 8));
      return;
    }
    if (!eligible) throw Error("Check availability and quantity.");
    await call("/campaign", {
      requestKey: key.current,
      workEmail: email,
      campaign: { company, department, logo, quantity: qty },
      design: { ...foldCard(chosen.design), premiumEdition: "gilded" },
    });
    go("/cart/purchase?quantity=" + qty);
  }
  return (
    <article className="corporate">
      <header>
        <h1>Order corporate cards</h1>
        <p>
          Choose your quantity and check out now. Add names, a personal message
          and a delivery date after payment.
        </p>
        <Link className="text-link" to="/cart/recover">
          Resume a paid order
        </Link>
      </header>
      <section id="estimate" className="corp-grid">
        <div className="corp-stack">
          <h2>Number of cards</h2>
          <div className="corp-choices">
            {["Pay per batch", "Annual credits · 10% off"].map((v, i) => (
              <button
                key={v}
                aria-pressed={annual === !!i}
                onClick={() => {
                  mode(!!i);
                  setQuote(false);
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <label>
            Recipients in batch
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="5000"
              value={count}
              onChange={(e) => change(e.target.value)}
            />
          </label>
          <div className="corp-choices">
            {presets.map((n) => (
              <button
                key={n}
                aria-pressed={qty === n}
                onClick={() => change(String(n))}
              >
                {n.toLocaleString("en-US")}
              </button>
            ))}
          </div>
          {price ? (
            <div className="corp-total" aria-live="polite">
              <span>
                {price.tier.name} · {money(price.rate)} per card
              </span>
              <strong>
                {money(price.total)} {annual ? "estimated total" : "total"}
              </strong>
              <span>
                Save {money(price.savings)} compared with $2.99 per card
              </span>
            </div>
          ) : (
            <p role="alert">Enter a whole number from 1 to 5,000.</p>
          )}
          <p>
            {annual
              ? "Annual plans require a separate agreement."
              : "The volume rate applies to every card in your order."}
          </p>
          <details
            className="corp-prices"
            open={window.matchMedia("(min-width: 780px)").matches}
          >
            <summary>View volume pricing tiers</summary>
            <div className="corp-rates">
              {tiers.map((t) => (
                <div key={t.name} data-selected={price?.tier === t}>
                  <strong>{t.name}</strong> {t.range}{" "}
                  <b>{money(estimate(t.min, annual).rate)}</b>
                </div>
              ))}
            </div>
          </details>
          <details>
            <summary>Check a CSV list before ordering</summary>
            <p>
              Use name and email columns. We count unique addresses in this
              browser. No names or addresses go into your quote. Add your list
              again after checkout.
            </p>
            <input
              aria-label="Check CSV"
              type="file"
              accept=".csv"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  if (f.size > 1048576)
                    throw Error("Choose a file under 1 MB.");
                  const result = parseCampaign(await f.text());
                  const total = result.people.filter((p) => !p.problem).length;
                  checked(
                    total +
                      " unique emails · " +
                      result.duplicates +
                      " duplicates · " +
                      (result.people.length - total) +
                      " need review",
                  );
                  if (total) change(String(total));
                } catch (e) {
                  checked((e as Error).message);
                }
              }}
            />
            <p role="status">{check}</p>
          </details>
        </div>
        <section className="corp-stack corp-panel">
          {!requestOnly && (
            <div className="corp-selected">
              <div>
                <DesignCanvas
                  value={chosen.design}
                  face="front"
                  thumbnail
                  still
                />
              </div>
              <div>
                <strong>{chosen.name}</strong>
                <br />
                <a className="text-link" href="#company-gallery">
                  Change design
                </a>
              </div>
            </div>
          )}
          {sent ? (
            <div role="status">
              <h2>Quote requested</h2>
              <p>
                Reference {sent}. Your request is in our team’s inbox. No
                payment was taken or cards sent.
              </p>
            </div>
          ) : (
            <form
              className="corp-stack"
              onSubmit={(e) => {
                e.preventDefault();
                void run(submit);
              }}
            >
              <h2>
                {requestOnly ? "Request a corporate quote" : "Check out now"}
              </h2>
              {requestOnly ? (
                <p>
                  We’ll review your preferred date and services before you
                  commit.
                </p>
              ) : (
                <>
                  <p>
                    Pay once with a card or a supported wallet at checkout.
                    Choose recipients later. Your paid cards do not expire.
                  </p>
                  {availability && (
                    <p role="status">
                      {!availability.limit
                        ? "Email delivery is currently paused. Please try again later."
                        : qty >= 25 && !availability.team
                          ? "Volume pricing is currently unavailable. You can still order up to 24 cards."
                          : qty > availability.availableToday
                            ? "You can buy all " +
                              qty +
                              " now. Up to " +
                              availability.availableToday +
                              " emails can go out today. The rest queue for later delivery."
                            : "You decide when to send. Nothing goes out at payment."}
                    </p>
                  )}
                  <label>
                    Work email for your receipt
                    <input
                      required
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                  {session?.configuration.testEmailOnly && (
                    <p>
                      For UAT, use a fictional address such as
                      buyer@example.test. The verification code appears on
                      screen.
                    </p>
                  )}
                </>
              )}
              <label>
                Company name{!requestOnly && " (optional)"}
                <input
                  required={requestOnly}
                  maxLength={40}
                  autoComplete="organization"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                />
              </label>
              {requestOnly ? (
                <>
                  <label>
                    Work email
                    <input
                      type="email"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                  <label>
                    Preferred send date (optional)
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </label>
                  <details>
                    <summary>Services to discuss ({wanted.length})</summary>
                    {services.map((name) => (
                      <label key={name} className="corp-check">
                        <input
                          type="checkbox"
                          checked={wanted.includes(name)}
                          onChange={(e) =>
                            setWanted(
                              e.target.checked
                                ? [...wanted, name]
                                : wanted.filter((s) => s !== name),
                            )
                          }
                        />
                        {name}
                      </label>
                    ))}
                  </details>
                  <label className="corp-check">
                    <input type="checkbox" required />
                    Contact me about this quote.
                  </label>
                </>
              ) : (
                <>
                  <label>
                    Cost center (optional)
                    <input
                      maxLength={60}
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                    />
                  </label>
                  <label>
                    Logo for the card header (optional)
                    <input
                      type="file"
                      accept="image/png,image/webp,image/jpeg"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void run(async () => setLogo(await logoData(f)));
                      }}
                    />
                  </label>
                  {logo && (
                    <>
                      <img src={logo} alt="Company logo preview" />
                      <button type="button" onClick={() => setLogo("")}>
                        Remove logo
                      </button>
                    </>
                  )}

                  {!!cart?.lines.length && (
                    <Link to="/cart" className="text-link">
                      Finish your existing cart first
                    </Link>
                  )}
                </>
              )}
              <button
                className="primary"
                disabled={
                  busy ||
                  !valid ||
                  !cart ||
                  !availability ||
                  (!requestOnly && (!eligible || !!cart.lines.length))
                }
              >
                {requestOnly
                  ? "Submit quote request"
                  : "Continue to checkout · " +
                    qty +
                    " cards · " +
                    money(price?.total ?? 0)}
              </button>
              {!annual && (
                <button
                  className="text-link"
                  type="button"
                  onClick={() => setQuote(!quote)}
                >
                  {quote
                    ? "Back to checkout"
                    : "Ask about invoicing or other services"}
                </button>
              )}
              {error && <p role="alert">{error}</p>}
              {session?.restricted && (
                <Link to="/cart">Start a new sender session</Link>
              )}
            </form>
          )}
        </section>
      </section>
      <section id="company-gallery" aria-label="Choose a company card">
        <h2>Choose a company card</h2>
        <p>
          Start with the suggested design or choose one here. You can edit the
          card after payment.
        </p>
        <div className="corp-choices">
          {["Featured", ...groups.map((g) => g.name)].map((name) => (
            <button
              key={name}
              aria-pressed={filter === name}
              onClick={() => choose(name)}
            >
              {name}
            </button>
          ))}
        </div>
        {catalogStatus === "loading" ? (
          <p role="status">Opening templates…</p>
        ) : catalogStatus === "failed" ? (
          <button onClick={retry}>Reload templates</button>
        ) : null}
        <ul className="template-gallery">
          {covers.map((item) => {
            const design =
              "design" in item
                ? item.design
                : createDesign(
                    "card",
                    item.category,
                    item.id as DesignDocument["template"],
                  );
            return (
              <li key={item.id}>
                <button
                  className="template-choice"
                  aria-label={"Choose " + item.name}
                  aria-pressed={chosen.name === item.name}
                  onClick={() => {
                    pick({ design, name: item.name });
                    setQuote(false);
                    jump();
                  }}
                >
                  <span className="template-thumbnail" aria-hidden="true" inert>
                    <DesignCanvas value={design} face="front" thumbnail still />
                  </span>
                  <span className="corp-name">{item.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </article>
  );
}
