import { keepsakePriceLabel } from "../modules/billing/pricing";
import { dataMode, request } from "./api";
import type { PopUpLayer } from "./OpenEffect";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { cardDesignWithNote, createDesign } from "../modules/design/contracts";
import { cardTemplates } from "../modules/media/catalog";
import { findCardConcept } from "../modules/media/card-concepts";
import { cardCategory } from "../modules/media/card-occasions";
import { CardViewer } from "./CardViewer";
import { DesignCanvas } from "./DesignEditor";
import { HomeComparison } from "./HomeComparison";
import { useReducedMotion } from "./KeepsakeCard";
import { go, Link } from "./shared";

const primaryCopy = {
  full: "Guests scan a QR code at the table, write a card and can add a gift. Read their cards together in your private Card Vault.",
  short: "Guests scan, write and send. Keep their cards in one private place.",
};

const questions = [
  ["Do guests need an account?", "No. Guests open your card box and write their cards in the browser."],
  ["Who pays?", "It costs $2.99 to send a digital card directly or leave a card in an event card box. Invitations and save-the-dates are free to send. Hosts pay once to download their cards."],
  ["How do gifts work?", "When you enable a gift service, guests complete their transfers in that app. Check your own app for receipt. TheDigitalCardBox never holds gift money."],
  ["Is my card box private?", "Your card box is never listed in a public directory. Share your link with the people you want to invite."],
  ["Can I use it without a QR code?", "Yes. The private link opens the same card box as the QR code."],
  ["How long can guests send cards?", "Dated card boxes accept cards through 90 days after the event. Wedding gifts can stay open for up to 12 months when enabled."],
  ["What is a keepsake book?", "It gathers eligible guest cards into one keepsake to read, download and print."],
  ["Can I print the cards?", "You can print a downloaded keepsake book from your browser."],
] as const;

const steps = [
  ["Create your card box", "Choose an occasion and a design."],
  ["Share your link or QR", "Send a free invitation or put a sign on the table."],
  ["Keep their cards", "Read them in your private Card Vault."],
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
    "Collect stories, jokes and birthday wishes in one place. For a single birthday greeting, send a Personal Card by email or text.",
    "Can the card box be a surprise?", "Yes. Share the private link with guests and save the cards for the reveal.",
    "Can I send just one card?", "Yes. Send a $2.99 Personal Card without opening a card box."],
  ["Sweet 16 & quinceañera", "/milestone-birthday-cards", "milestone", "Sweet 16", "Sweet 16", "Sweet 16 and quinceañera cards",
    "Save messages from the people who have watched them grow. Share the link with family, friends and guests who are celebrating from far away.",
    "Can I set up a quinceañera card box?", "Yes. Choose Quinceañera from More occasions and customize the title and design.",
    "Can guests write in Spanish?", "Yes. Guests write their own messages and can use the language they prefer."],
  ["Retirement", "/retirement-cards", "retirement", "Retirement", "Retirement", "Retirement cards and farewell wishes",
    "Gather thank-yous, favorite memories and good wishes for what comes next. Share the private box with former colleagues and the people at the farewell.",
    "Can a team collect cards together?", "Yes. One organizer can share the same private link with colleagues.",
    "Who chooses the cards for the keepsake?", "You choose which eligible guest cards to include."],
  ["Celebration of life", "/sympathy-cards", "remembrance", "Wake / Celebration of Life", "Remembrance", "Sympathy cards and memorial card boxes",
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
  return (
    <dl className="audit-price-rows">
      <div><dt>Invitations and save-the-dates</dt><dd>Free to send</dd></div>
      <div><dt><ResponsiveCopy full="Guest and Personal Cards" short="Guest and Personal Cards" /></dt><dd>$2.99 each</dd></div>
      <div><dt><ResponsiveCopy full="Card box and private Card Vault" short="Private card box" /></dt><dd>Free to open</dd></div>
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

function HeroMedia() {
  const reduced = useReducedMotion();
  const media = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  function toggle() {
    if (!showVideo) {
      setShowVideo(true);
      return;
    }
    if (media.current?.paused) void media.current.play().catch(() => {});
    else media.current?.pause();
  }
  return (
    <figure className="audit-hero-media">
      <img src="/images/wedding-welcome.webp"
        srcSet="/images/wedding-welcome-small.webp 600w, /images/wedding-welcome.webp 1600w"
        sizes="(max-width: 767px) 100vw, 52vw"
        width="1600" height="1067" fetchPriority="high"
        alt="A wedding guest scanning a card box sign" />
      <div className="audit-hero-card" aria-hidden="true" inert>
        <DesignCanvas still face="front" value={createDesign("card", "Wedding", "scene-card-rosewater-v2")} />
      </div>
      {showVideo && <video ref={media} muted playsInline autoPlay={!reduced} loop poster="/images/wedding-walkthrough.webp"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        aria-label="TheDigitalCardBox walkthrough">
        <source src="/images/wedding-walkthrough.webm" type="video/webm" />
        <source src="/images/wedding-walkthrough.mp4" type="video/mp4" />
        <track kind="captions" src="/images/wedding-walkthrough.vtt" srcLang="en" label="English" />
      </video>}
      <button className="secondary audit-video-toggle" type="button" onClick={toggle}>
        {playing ? "Pause walkthrough" : "Play walkthrough"}
      </button>
    </figure>
  );
}

function Section({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={"audit-section " + className}>{children}</section>;
}

export function SampleEnvelope() {
  return <div className="audit-home-envelope">
          <CardViewer design={sampleDesign(0)} sender="Jordan" recipient="Maya & Alex" sealed envelopeTile openFromTile
            label="Open sample envelope for Maya & Alex" toolbarTitle="Sample card" />
        </div>;
}

export function OccasionLinks() {
  return <>
    <h2 id="occasion-links">Find your occasion</h2>
    <nav className="audit-occasions" aria-labelledby="occasion-links">
      {occasionLinks.map(([title, to, image]) => (
        <Link key={to} to={to}><img loading="lazy" src={`/images/occasion-${image}.webp`} alt="" width="300" height="160" />{title}</Link>
      ))}
    </nav>
  </>;
}

export function AuditHome() {
  return (
    <div className="audit-home">
      <section className="audit-hero">
        <div className="audit-hero-copy">
          <p className="eyebrow"><ResponsiveCopy full="Digital card box for weddings, showers and graduations" short="Digital card boxes" /></p>
          <h1>The card box, reimagined for your phone.</h1>
          <p className="audit-lead"><ResponsiveCopy {...primaryCopy} /></p>
          <div className="audit-hero-actions">
            <Link className="primary audit-desktop" to="/start">Create your card box</Link>
            <Link className="secondary" to="/sample-card-box">See a sample card box</Link>
          </div>
          <div className="audit-desktop"><GuestLinkForm /></div>
          <p className="audit-desktop">No app for guests · Private link · Yours to keep</p>
        </div>
        <HeroMedia />
      </section>
      <Section>
        <div className="audit-product-split"><div><h2>Three steps. No envelopes.</h2>
        <ol className="audit-steps">
          {steps.map(([title, description]) => <li key={title}><strong>{title}</strong><p>{description}</p></li>)}
        </ol></div><div className="audit-desktop audit-step-example"><DesignCanvas still value={createDesign("invitation", "Wedding", "scene-invite-rosewater-v2")} /></div></div>
      </Section>
      <Section className="audit-desktop">
        <h2>Gifts go straight to them.</h2>
        <p>Guests can choose Venmo, PayPal, Cash App or Zelle when you enable a service. Gift money moves in their app. You check receipt in yours.</p>
        <a href="#gift-faq">Read the gift FAQ</a>
      </Section>
      <Section className="audit-desktop">
        <h2>From a shoebox of envelopes to every word, kept.</h2>
        <HomeComparison />
      </Section>
      <Section>
        <h2>Open a card</h2>
        <div className="audit-home-envelope">
          <CardViewer design={sampleDesign(0)} sender="Jordan" recipient="Maya & Alex" sealed envelopeTile openFromTile
            label="Open sample envelope for Maya & Alex" toolbarTitle="Sample card" />
        </div>
      </Section>
      <Section className="audit-desktop">
        <OccasionLinks />
      </Section>
      <Section className="audit-desktop">
        <h2>Read them again in your Card Vault.</h2>
        <p>Once cards close, download your cards and keepsake book for {keepsakePriceLabel}, no matter how many cards you receive.</p>
        <SampleCards />
        <Link to="/sample-card-box" className="secondary">Explore the sample vault</Link>
      </Section>
      <Section className="audit-desktop">
        <div className="audit-product-split"><div><h2>Personal Cards</h2>
        <p>One card, for one person, delivered by email or text. $2.99.</p>
        <Link className="secondary" to="/send">Send a personal card</Link></div>
        <div className="audit-step-example"><DesignCanvas face="front" value={createDesign("card", "Birthday", "sweet-sixteen")} /></div></div>
      </Section>
      <Section>
        <h2>Simple pricing</h2>
        <PriceRows />
        <Link to="/pricing">See full pricing</Link>
      </Section>
      <Section><GiftFaq all /></Section>
      <Section className="audit-closing audit-desktop">
        <h2>Ready when your guests are.</h2>
        <Link className="secondary" to="/start">Create your card box</Link>
      </Section>
      <div className="audit-bottom-action audit-phone"><Link className="primary" to="/start">Create your card box</Link></div>
    </div>
  );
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
const sampleTemplates = ["scene-card-rosewater-v2", "studio-porcelain-v1", "studio-ribbon-v1", "studio-black-tie-v1", "studio-pearl-v1", "scene-card-citrus-v2"] as const;
function sampleDesign(index: number) {
  const [name, note] = sampleMessages[index]!;
  const design = cardDesignWithNote(createDesign("card", "Wedding", sampleTemplates[index % sampleTemplates.length]), note);
  return { ...design, blocks: design.blocks.map(block => block.id === "signature" ? { ...block, text: name } : block) };
}

const samplePopUp: readonly PopUpLayer[] = [
  { src: "/templates/inside/rosewater-peony.svg", depth: .22, anchor: "fold" },
  { src: "/templates/inside/rosewater-peony.svg", depth: .48, anchor: "base" },
];

function SampleCards({ count = 3, canOpen = false }: { count?: number; canOpen?: boolean }) {
  return <div className="audit-sample-grid">{sampleMessages.slice(0, count).map(([name], index) =>
    <article key={name}>
      {canOpen ? <CardViewer design={sampleDesign(index)} sender={name} recipient="Maya & Alex" sealed
        label={`Open card from ${name}`} toolbarTitle={`From ${name}`} popup={index === 0 ? samplePopUp : undefined}
        tile={<DesignCanvas face="front" value={sampleDesign(index)} still />} />
        : <DesignCanvas face="front" value={sampleDesign(index)} still />}
      <h3>From {name}</h3>
    </article>
  )}</div>;
}

export function CardExamples() {
  const examples = [
    ["Wedding", "scene-card-rosewater-v2"],
    ["New baby", "scene-card-meadow-v2"],
    ["Graduation", "studio-laurel-v1"],
    ["Birthday", "studio-cherry-v1"],
  ] as const;
  return <div className="audit-sample-grid audit-example-grid" aria-label="Card examples">
    {examples.map(([occasion, template]) => {
      const design = createDesign("card", occasion, template);
      return <article key={template}>
        <CardViewer design={design} sealed openFromTile label={`Open ${occasion.toLowerCase()} card example`} toolbarTitle={`${occasion} card`}
          tile={<DesignCanvas face="front" value={design} still />} />
      </article>;
    })}
  </div>;
}

function SampleFold({ index }: { index: number }) {
  const [sender, note] = sampleMessages[index]!;
  const design = sampleDesign(index);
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
  const [view, setView] = useState("Guest view");
  return (
    <section className="audit-section audit-reading audit-sample">
      <p className="eyebrow">Sample card box</p>
      <h1>Maya &amp; Alex</h1><p>June 12, 2027</p>
      <div className="audit-filters" role="group" aria-label="Sample view">
        {["Guest view", "Card Box", "Keepsake book"].map(item =>
          <button key={item} type="button" aria-pressed={view === item} onClick={() => setView(item)}>{item}</button>
        )}
      </div>
      {view === "Card Box" ? <>
        <h2>12 cards</h2>
        <Link to="/card-boxes" className="secondary">Explore the sample organizer</Link>
        <SampleCards count={12} canOpen />
      </> : view === "Keepsake book" ? <>
        <h2>Maya &amp; Alex’s keepsake book</h2>
        <div className="audit-book-editorial">
          <SampleFold index={0} />
        </div>
        <h3>One-time keepsake price</h3>
        <p><strong>{keepsakePriceLabel}</strong> for any number of cards.</p>
      </> : <>
        <p>Leave us a few words to read after the wedding.</p>
        <p>Cards are $2.99 each. No account needed.</p>
        <SampleCards />
        <p className="audit-sample-gift"><strong>Optional gift.</strong> Guests can choose Cash App, Venmo, Zelle, or PayPal when the host enables them. This sample accepts no payments.</p>
        <Link to="/cards?category=Wedding" className="secondary">Browse wedding card designs</Link>
      </>}
    </section>
  );
}

export function OccasionPage({ path }: { path: string }) {
  const [replaced, setReplaced] = useState<string[] | undefined>(dataMode === "server" ? undefined : []);
  useEffect(() => {
    if (dataMode !== "server") return;
    let active = true;
    void request<{replaced: string[]}>("/api/templates")
      .then(catalog => { if (active) setReplaced(catalog.replaced); })
      .catch(() => { /* The gallery link remains usable on failure. */ });
    return () => { active = false; };
  }, []);
  const available = (id: string) => replaced && !replaced.includes("card/" + id);
  const occasion = occasionLinks.find(([, to]) => to === path);
  if (!occasion) return null;
  const [title, , image, eventType, category, heading, intro, question, answer, secondaryQuestion, secondaryAnswer] = occasion;
  const filter = cardCategory(category);
  const names = path === "/milestone-birthday-cards" ? [filter, "Quinceañera"] : [filter];
  const namesOccasion = (id: string) => Number(findCardConcept(id)?.front.toLowerCase().includes(filter.toLowerCase()) ?? false);
  const cards = cardTemplates.filter(card => available(card.id) && card.id !== "blank" && names.includes(cardCategory(card.category)))
    .sort((left, right) => namesOccasion(right.id) - namesOccasion(left.id));
  const visibleCards = names.length > 1
    ? names.flatMap(name => cards.filter(card => cardCategory(card.category) === name).slice(0, 3))
    : cards.slice(0, 6);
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
        <div className="audit-sample-grid">{visibleCards.map(card => (
          <article key={card.id}><Link className="occasion-design-tile" aria-label={card.name} to={`/cards?template=${encodeURIComponent(card.id)}`}>
            <DesignCanvas face="front" value={createDesign("card", card.category, card.id)} still />
          </Link></article>
        ))}</div>
        <Link to={`/cards?occasion=${encodeURIComponent(names.join(","))}`}>See all {cards.length} {title.toLowerCase()} designs</Link>
      </Section>
      <Section className="audit-faq"><h2>Frequently asked questions</h2>
        <details><summary>{question}</summary><p>{answer}</p></details>
        <details><summary>{secondaryQuestion}</summary><p>{secondaryAnswer}</p></details>
      </Section>
    </div>
  );
}
