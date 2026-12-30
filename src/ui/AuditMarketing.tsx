import {useStore} from "./state";
import {unitPrice} from "../modules/billing/cart-pricing";
import { keepsakePriceLabel } from "../modules/billing/pricing";
import { publishedCards, usePublishedCatalog } from "./editorTemplates";
import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { cardDesignWithNote, createDesign } from "../modules/design/contracts";
import { collections, type Edition } from "../modules/design/artist";
import type { DesignDocument } from "../modules/design/contracts";
import { CardViewer } from "./CardViewer";
import { DesignCanvas } from "./DesignEditor";
import { go, Link } from "./shared";

const questions = [
  ["Do guests need an account?", "No. Guests open your card box and write their cards in the browser."],
  ["Who pays?", "Sending a digital card directly or leaving one in an event card box costs $2.99, while invitations and save-the-dates are completely free. Hosts can pay a one-time fee of $14.99 to save their cards forever in a Card Vault. If a host prefers not to keep their cards after the event, they can skip creating a Card Vault and pay nothing at all."],
  ["How do gifts work?", "When you enable a gift service, guests complete their transfers in that app. Check your own app for receipt. TheDigitalCardBox never holds gift money."],
  ["Is my card box private?", "Your card box is never listed in a public directory. Share your link with the people you want to invite."],
  ["Can I use it without a QR code?", "Yes. The private link opens the same card box as the QR code."],
  ["How long can guests send cards?", "Dated card boxes accept cards through 90 days after the event. Wedding gifts can stay open for up to 12 months when enabled."],
  ["What is a keepsake book?", "It’s a digital album of cards their senders agreed to include. Choose Editorial or Collage."],
  ["Can I print the cards?", "You can print a downloaded keepsake book from your browser."],
] as const;

export const occasionLinks = [
  ["Wedding", "/wedding-card-box", "wedding", "Wedding", "Wedding", "Wedding cards and card boxes",
    "Collect the words your guests write between the ceremony and the last dance. Put a QR sign by the guest book and share the same link with friends who can’t attend.",
    "Can I use the QR code at the reception?", "Yes. Print a sign for the welcome table, place settings or guest book.",
    "Can guests leave a wedding gift later?", "You can keep enabled wedding gift services open for up to 12 months."],
  ["Bridal shower", "/bridal-shower-card-box", "bridal-shower", "Bridal shower", "Bridal shower", "Cards for a bridal shower",
    "Invite guests to share advice, favorite stories and good wishes for the bride. She can come back to their words long after the shower.",
    "Can a friend organize the card box?", "Yes. The organizer can create the box and manage who receives the private link.",
    "How do I share it with guests?", "Add the private link to a free invitation or put a QR sign beside the favors."],
  ["Baby shower", "/baby-shower-cards", "baby-shower", "Baby shower", "Baby shower", "Baby shower cards and wishes",
    "Give friends and family a place to welcome the baby, share encouragement and write notes the family can read together later.",
    "Can family send notes from out of town?", "Yes. They can write a card from the private link on their phone.",
    "Can I open a box before we’ve chosen a name?", "Yes. Give the card box a title such as Welcome, baby and personalize the design when you’re ready."],
  ["Graduation", "/graduation-cards", "graduation", "Graduation", "Graduation", "Graduation cards and card boxes",
    "Bring together advice from teachers, congratulations from family and memories from friends as your graduate starts their next chapter.",
    "Can I share it before the graduation party?", "Yes. Send the link in advance once the card box is open.",
    "Do I need to print a sign?", "No. The same private link works in a text, email or graduation announcement."],
  ["Birthday", "/birthday-cards", "birthday", "Birthday", "Birthday", "Birthday cards and card boxes",
    "Collect stories, jokes and birthday wishes in one place. For a birthday greeting, send a digital card directly.",
    "Can the card box be a surprise?", "Yes. Share the private link with guests and save the cards for the reveal.",
    "Can I send a digital card without a card box?", "Yes. Choose a design and send a private card link for $2.99."],
  ["Sweet 16 & quinceañera", "/milestone-birthday-cards", "milestone", "Sweet 16", "Birthday", "Sweet 16 and quinceañera cards",
    "Save messages from the people who have watched them grow. Share the link with family, friends and guests who are celebrating from far away.",
    "Can I set up a quinceañera card box?", "Yes. Choose Quinceañera from More occasions and customize the title and design.",
    "Can guests write in Spanish?", "Yes. Guests write their own messages and can use the language they prefer."],
  ["Retirement", "/retirement-cards", "retirement", "Retirement", "Retirement", "Retirement cards and farewell wishes",
    "Gather thank-yous, favorite memories and good wishes for what comes next. Share the private box with former colleagues and the people at the farewell.",
    "Can a team collect cards together?", "Yes. One organizer can share the same private link with colleagues.",
    "Can senders choose whether their card goes in the book?", "Yes. Each sender chooses whether their card can appear in the keepsake book."],
  ["Celebration of life", "/sympathy-cards", "remembrance", "Wake / Celebration of Life", "Sympathy", "Sympathy cards and memorial card boxes",
    "Give family and friends a quiet place to share a memory or a few words of comfort. Keep their notes together to revisit whenever you’re ready.",
    "Can we collect memories without enabling gifts?", "Yes. Leave gift services off and guests will see the card option.",
    "Can people write even if they can’t attend the service?", "Yes. Share the private link with anyone you’d like to invite to contribute."],
] as const;
function ResponsiveCopy({ full, short }: { full: string; short: string }) {
  return <><span className="audit-desktop">{full}</span><span className="audit-phone">{short}</span></>;
}

export function GiftFaq({ all = false }: { all?: boolean }) {
  return (
    <section className="audit-faq" id={all ? "gift-faq" : undefined}>
      <h2>Frequently asked questions</h2>
      {(all ? questions : questions.slice(0, 3)).map(([question, answer]) => (
        <details key={question}><summary>{question}</summary><p>{answer}</p></details>
      ))}
    </section>
  );
}

export function PriceRows() {
  const {configuration:{bulkDiscount, billing,bulkCart}}=useStore();
  return (
    <dl className="audit-price-rows">
      <div><dt>Invitations and save-the-dates</dt><dd>Free to send</dd></div>
      <div><dt>Guest cards and digital cards</dt><dd>{bulkCart?"$"+(billing.prices["premium-card"]/100).toFixed(2)+" per person":"$2.99 each"}</dd></div>
      {bulkCart&&bulkDiscount?.steps.map(s=><div key={s.minQuantity}><dt>{bulkDiscount.label} · {s.minQuantity}+ cards</dt><dd>{"$"+(unitPrice(billing.prices["premium-card"],s)/100).toFixed(2)} each</dd></div>)}
      <div><dt>Private card box</dt><dd>Free to open</dd></div>
      <div><dt><ResponsiveCopy full="Download cards and keepsake book" short="Downloads and keepsake" /></dt><dd>{keepsakePriceLabel}</dd></div>
    </dl>
  );
}

function GuestLinkForm() {
  const [error, setError] = useState("");
  function open(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const entry = String(new FormData(e.currentTarget).get("invitation")).trim();
    try {
      const value = /^[a-zA-Z0-9_-]{6,100}$/.test(entry) ? "/g/" + entry : entry;
      const url = new URL(value, location.origin);
      if (url.origin !== location.origin || !/^\/g\/[a-zA-Z0-9_-]{6,100}\/?$/.test(url.pathname))
        throw new Error();
      go(url.pathname);
    } catch {
      setError("Enter a card box link from this site or its invitation code.");
    }
  }
  return (
    <form className="audit-invitation-form" onSubmit={open}>
      <label htmlFor="audit-invitation">Have a card box link or code?</label>
      <div><input id="audit-invitation" name="invitation" autoComplete="off" required />
        <button className="secondary">Open</button></div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function Section({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={"audit-section " + className}>{children}</section>;
}

export function GuestEntry() {
  return <section className="audit-section audit-reading"><h1>Open your card box</h1><GuestLinkForm />
    <p>Use the invite your host shared with you.</p>
    <Link to="/sample-card-box">See a sample card box</Link></section>;
}

const sampleMessages = [
  ["Jordan", "Here’s to slow Sunday mornings and a lifetime of shared adventures."],
  ["Anika", "May your home always have a seat for friends and something warm on the stove."],
  ["Sam", "Watching the two of you make each other laugh was my favorite part of today."],
  ["Riley", "Wishing you long walks, good books and many dance floors together."],
  ["Mina", "Every little detail felt like the two of you. Thank you for sharing this day."],
  ["Lee", "May the years bring more reasons to celebrate than you can count."],
  ["Taylor", "I hope you still make each other laugh like this when you’re eighty."],
  ["Avery", "I’m so happy to be part of your story. Congratulations to you both."],
  ["Chris", "To building a life full of good surprises and familiar comforts."],
  ["Morgan", "What a beautiful start. I’ll remember this evening for a long time."],
  ["Cameron", "All my love for the road ahead, wherever it takes you."],
  ["Priya", "Cheers to the two of you and the life you’re choosing together."],
];
function weddingSamples(editions: Edition[]) {
  const covers = publishedCards(editions, "Wedding", /rings/i)
    .filter(e => !e.design.blocks.some(block => block.panel === "front" && block.text.trim()));
  return sampleMessages.map(([name, note], index) => {
    const base = covers[index % covers.length]?.design ?? createDesign("card", "Wedding", "blank");
    const design = cardDesignWithNote(base, note);
    return { ...design, blocks: design.blocks.map(block => block.id === "signature" ? { ...block, text: name } : block) };
  });
}

function SampleCards({ designs, canOpen = false }: { designs: DesignDocument[]; canOpen?: boolean }) {
  return <div className="audit-sample-grid">{designs.map((design, index) => {
    const [name] = sampleMessages[index]!;
    const tile = <DesignCanvas face="front" value={design} still />;
    return <article key={name}>
      {canOpen ? <CardViewer design={design} sender={name} recipient="Maya & Alex" sealed
        label={`Open card from ${name}`} toolbarTitle={`From ${name}`} tile={tile} /> : tile}
      <h3>From {name}</h3>
    </article>;
  })}</div>;
}

function SampleFold({ index, design }: { index: number; design: DesignDocument }) {
  const [sender, note] = sampleMessages[index]!;
  return <article className="audit-sample-fold">
    <CardViewer design={design} sender={sender} recipient="Maya & Alex" label={`Open card from ${sender}`} toolbarTitle={`From ${sender}`}
      tile={<DesignCanvas face="front" value={design} still />} sealed />
    <div className="audit-sample-fold-inside">
      <DesignCanvas face="insideRight" value={design} noteOverride={note} sender={sender} />
      <p>From {sender}</p>
    </div>
  </article>;
}

export function SampleCardBox() {
  const { catalog, catalogStatus, retry } = usePublishedCatalog();
  const designs = weddingSamples(catalog.editions);
  const [view, setView] = useState("Guest view");
  const [layout, setLayout] = useState("Editorial");
  return (
    <section className="audit-section audit-reading audit-sample">
      <p className="eyebrow">Sample card box</p>
      <h1>Maya &amp; Alex</h1><p>June 12, 2027</p>
      <div className="audit-filters" role="group" aria-label="Sample view">
        {["Guest view", "Card Box", "Keepsake book"].map(item =>
          <button key={item} type="button" aria-pressed={view === item} onClick={() => setView(item)}>{item}</button>
        )}
      </div>
      {catalogStatus === "loading" ? <p role="status">Loading wedding cards…</p> :
        catalogStatus === "failed" ? <button type="button" onClick={retry}>Retry loading wedding cards</button> :
        view === "Card Box" ? <>
        <h2>12 cards</h2>
        <Link to="/card-boxes" className="secondary">Explore the sample organizer</Link>
        <SampleCards designs={designs} canOpen />
      </> : view === "Keepsake book" ? <>
        <h2>Maya &amp; Alex’s keepsake book</h2>
        <div className="audit-filters" role="group" aria-label="Book layout">
          {["Editorial", "Collage"].map(item =>
            <button key={item} type="button" aria-pressed={layout === item} onClick={() => setLayout(item)}>{item}</button>
          )}
        </div>
        {layout === "Editorial" ? <div className="audit-book-editorial">
          <SampleFold design={designs[0]} index={0} />
        </div> : <div className="audit-book-collage">{[0, 1, 2, 3].map(index => <SampleFold key={index} design={designs[index]} index={index} />)}</div>}
        <h3>One-time keepsake price</h3>
        <p>{keepsakePriceLabel} per card box, regardless of card count.</p>
      </> : <>
        <p>Leave us a few words to read after the wedding.</p>
        <p>Cards are $2.99 each. No account needed.</p>
        <SampleCards designs={designs.slice(0, 3)} />
        <p className="audit-sample-gift"><strong>Optional gift.</strong> Guests can choose Cash App, Venmo, Zelle, or PayPal when the host enables them. This sample accepts no payments.</p>
        <Link to="/cards?occasion=Wedding#studio-templates" className="secondary">Browse wedding card designs</Link>
      </>}
    </section>
  );
}

export function OccasionPage({ path }: { path: string }) {
  const { catalog, catalogStatus, retry } = usePublishedCatalog();
  const occasion = occasionLinks.find(([, to]) => to === path);
  if (!occasion) return null;
  const [title, , image, eventType, category, heading, intro, question, answer, secondaryQuestion, secondaryAnswer] = occasion;
  const cards = publishedCards(catalog.editions, category);
  const stationery = catalog.editions.filter(e => {
    if (e.kind === "card") return false;
    const words = e.name + " " + e.keywords;
    if (image === "milestone") return /sweet 16|quince/i.test(words);
    if (image === "retirement") return /retirement/i.test(words);
    return image === "remembrance" && e.category === "Remembrance";
  });
  const designs = [...stationery, ...cards].slice(0, 6);
  const browse = image === "retirement" && !cards.length ? "/invitations?q=Retirement"
    : "/cards?occasion=" + encodeURIComponent(category) + "#studio-templates";
  return (
    <div className="audit-reading audit-occasion-page">
      <section className="audit-hero">
        <div className="audit-hero-copy"><h1>{heading}</h1>
          <p>{intro}</p>
          <div className="audit-hero-actions">
            <Link className="primary" to={`/start?occasion=${encodeURIComponent(eventType)}`}>Create a card box</Link>
            <Link className="secondary" to="/sample-card-box">See a sample card box</Link>
          </div>
        </div>
        <img src={`/images/occasion-${image}.webp`} alt="" width="435" height="435" fetchPriority="high" />
      </section>
      <Section><h2>{title} designs</h2>
        {catalogStatus === "loading" ? <p role="status">Loading designs…</p> :
          catalogStatus === "failed" ? <button type="button" onClick={retry}>Retry loading designs</button> :
          <div className="audit-sample-grid">{designs.map(item => {
            const route = item.kind === "card" ? "/cards" : item.kind === "invitation" ? "/invitations" : "/save-the-dates";
            return <article key={item.id}>
              <Link to={route + "?template=" + item.id} aria-label={collections[item.kind] + " · " + item.name}>
                <DesignCanvas still face="front" value={item.design} />
                <span>{item.kind === "card" ? "Card" : item.kind === "invitation" ? "Invitation" : "Save the date"} · {item.name}</span>
              </Link>
            </article>;
          })}</div>}
        <Link to={browse}>{browse.startsWith("/invitations") ? "Browse retirement invitations" : "Browse more card designs"}</Link>
      </Section>
      <Section className="audit-faq"><h2>Frequently asked questions</h2>
        <details><summary>{question}</summary><p>{answer}</p></details>
        <details><summary>{secondaryQuestion}</summary><p>{secondaryAnswer}</p></details>
      </Section>
    </div>
  );
}
